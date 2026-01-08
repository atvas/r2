import { DurableObject } from "cloudflare:workers";
import { drizzle } from 'drizzle-orm/d1';
import { messages, members } from '../db/schema';
import { eq } from 'drizzle-orm';
import {Bindings} from "../types";
import {customAlphabet} from "nanoid";

// 定义 Session 数据结构，方便类型提示
interface SessionData {
    id: number;
    username: string;
    joinedAt: number;
}

export class ChatRoom extends DurableObject<Bindings> {
    // 内存中的“真实 RoomID”，从构造函数或首次请求中恢复
    private realRoomId: string | null = null;

    constructor(ctx: DurableObjectState, env: any) {
        super(ctx, env);

        // 设置自动心跳响应(不产生额外费用)
        this.ctx.setWebSocketAutoResponse(
            new WebSocketRequestResponsePair("ping", "pong")
        );

        // 初始化时尝试恢复 realRoomId（如果有）
        this.ctx.blockConcurrencyWhile(async () => {
            this.realRoomId = await this.ctx.storage.get<string>('realRoomId') || null;
        });
    }

    async fetch(request: Request) {
        if (request.headers.get("Upgrade") !== "websocket") {
            return new Response("Expected WebSocket", { status: 426 });
        }

        // 1. 获取鉴权数据
        const userDataStr = request.headers.get("X-User-Data");
        const roomId = request.headers.get("X-Room-Id");

        if (!userDataStr || !roomId) {
            return new Response("Missing headers", { status: 400 });
        }

        // 2. 首次初始化 RoomID (如果还没存过)
        if (!this.realRoomId) {
            this.realRoomId = roomId;
            await this.ctx.storage.put('realRoomId', roomId);
        }

        // 3. 准备 Session 数据
        const user = JSON.parse(userDataStr);
        const sessionData: SessionData = {
            id: user.id,
            username: user.username,
            joinedAt: Date.now()
        };

        const pair = new WebSocketPair();
        const [client, server] = Object.values(pair);

        this.ctx.acceptWebSocket(server, [JSON.stringify(sessionData)]);
        server.serializeAttachment(JSON.stringify({
            id: user.id,
            username: user.username,
            joinedAt: Date.now()
        }));

        return new Response(null, { status: 101, webSocket: client });
    }


    // --- WebSocket Hibernation 事件处理 ---
    async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
        // 恢复用户信息
        const user = JSON.parse(ws.deserializeAttachment() as string) as SessionData;
        // 解析消息
        let content = "";
        let contentType = "";
        try {
            if (typeof message === 'string') {
                try {
                    const parsed = JSON.parse(message);
                    content = parsed.content || message; // 如果是 JSON 取 content，否则当做纯文本
                    contentType = parsed.type || 'TEXT'
                } catch {
                    content = message;
                    contentType = "TEXT"
                }
            } else {
                content = "[Binary Message]";
            }
        } catch (e) {
            return;
        }

        if (!content.trim()) return;
        const fullMsgId = customAlphabet('0123456789', 16)
        // 1. 构造标准消息体
        const fullMsg = {
            type: contentType || 'MSG',
            id: fullMsgId(),
            senderId: user.id,
            senderName: user.username,
            content: content,
            createdAt: new Date().toISOString()
        };

        // 2. 广播 (Broadcast)
        // 使用 getWebSockets() 获取所有连接，支持休眠唤醒
        this.broadcast(JSON.stringify(fullMsg));

        // 3. 异步持久化 (不阻塞 WebSocket 返回)
        // 使用 ctx.waitUntil 确保 DO 在休眠前完成这些任务
        if (this.realRoomId) {
            this.ctx.waitUntil(this.processMessage(this.realRoomId, user, content,contentType));
        }
    }

    async webSocketClose(ws: WebSocket, code: number, reason: string, wasClean: boolean) {
        // 可选：处理用户断开，例如更新“在线人数”
        // const user = JSON.parse(ws.deserializeAttachment() || "{}");
        // console.log(user.username, "left");
    }

    async webSocketError(ws: WebSocket, error: any) {
        console.error("Socket error:", error);
    }

    // --- 内部逻辑 ---
    broadcast(msg: string) {
        // 遍历所有由 acceptWebSocket 接管的连接
        for (const ws of this.ctx.getWebSockets()) {
            try {
                ws.send(msg);
            } catch (e) {
            }
        }
    }


    async processMessage(roomId: string, sender: SessionData,content: string,contentType: string) {
        const db = drizzle(this.env.D1Databases);
        // A. 写入历史消息
        try {
            await db.insert(messages).values({
                roomId,
                senderId: sender.id,
                senderName: sender.username,
                content,
                type: contentType
            });
        } catch (e) {
            console.error("Save message failed:", e);
        }

        // B. 消息通知 Fan-out (发给不在当前房间内的成员)
        try {
            const memberList = await db.select().from(members).where(eq(members.roomId, roomId)).all();
            // 使用 Service Binding 并发发送通知
            const notifyPromises = memberList.map(m => {
                // if (m.userId === sender.id) return Promise.resolve();
                // 优化：只通知“不在线”的用户？
                const inboxId = this.env.USER_INBOX.idFromName(m.userId.toString());
                const inbox = this.env.USER_INBOX.get(inboxId);

                // 使用 fire-and-forget 模式，不等待 fetch 返回结果，加快速度
                return inbox.fetch("http://internal/notify", {
                    method: "POST",
                    body: JSON.stringify({
                        roomId,
                        senderId: sender.id,
                        senderName: sender.username,
                        content,
                        contentType: contentType
                    })
                }).catch(err => console.error("Notify failed for", m.userId, err));
            });
            await Promise.all(notifyPromises);
        } catch (e) {
            console.error("Fan-out failed:", e);
        }
    }
}
