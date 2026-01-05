import {Bindings} from "../types";
import {DurableObject} from "cloudflare:workers";

export class UserInbox extends DurableObject {
    constructor(ctx: DurableObjectState, env: Bindings) {
        super(ctx, env);

        this.ctx.setWebSocketAutoResponse(
            new WebSocketRequestResponsePair("ping", "pong")
        );
    }

    async fetch(request: Request) {
        const url = new URL(request.url);

        // 1. 处理 WebSocket 连接请求 (来自前端)
        if (request.headers.get("Upgrade") === "websocket") {
            const pair = new WebSocketPair();
            const [client, server] = Object.values(pair);

            // 接受连接，并标记 Tag (例如 "default")
            this.ctx.acceptWebSocket(server, ["default"]);

            return new Response(null, { status: 101, webSocket: client });
        }

        // 2. 处理内部通知请求 (来自 ChatRoom DO)
        if (request.method === "POST" && url.pathname === "/notify") {
            try {
                const data = await request.json() as any;

                // 关键修复：主动获取所有 WebSocket 并发送
                // 即使 DO 刚醒来，getWebSockets() 也能拿到通过 Hibernation 保持的连接
                const websockets = this.ctx.getWebSockets();

                // 如果用户不在线（没有 WS 连接），这里 websockets 是空数组
                // 这很正常，说明只需存库，不用推送
                if (websockets.length > 0) {
                    const msg = JSON.stringify({
                        type: 'NOTIFICATION',
                        ...data
                    });

                    for (const ws of websockets) {
                        try {
                            ws.send(msg);
                        } catch (e) {
                            // 忽略发送失败 (连接可能刚好断了)
                        }
                    }
                }

                return new Response("Notification Sent", { status: 200 });
            } catch (e) {
                console.error("UserInbox notify error:", e);
                return new Response("Internal Error", { status: 500 });
            }
        }

        return new Response("Not Found", { status: 404 });
    }

    // 必须实现这个方法，否则 Hibernation 会报错
    async webSocketMessage(ws: WebSocket, message: string) {
        // UserInbox 通常只收 Ping 或者忽略客户端消息
    }

    async webSocketClose(ws: WebSocket) {
        // 用户断开
    }
}