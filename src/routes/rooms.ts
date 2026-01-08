import { Hono } from 'hono';
import { drizzle } from 'drizzle-orm/d1';
import {eq, and, ne, asc, sql, exists, aliasedTable, inArray, count, lt, desc} from 'drizzle-orm';
import {rooms, members, users, messages} from '../db/schema';
import { authMiddleware } from '../lib/auth';
import {decodeCursor, encodeCursor} from "../lib/utils";

const app = new Hono<{ Bindings: any, Variables: { user: any } }>();
app.use('*', authMiddleware);

// 创建房间 (支持私聊/群聊)
app.post('/create', async (c) => {
    const db = drizzle(c.env.D1Databases);
    const me = c.get('user').id;
    const { type, name, memberIds } = await c.req.json();

    let safeMemberIds : Array<number> = [];
    if (Array.isArray(memberIds)) {
        safeMemberIds = [...new Set(memberIds)] // 去重
            .map(id => Number(id))              // 确保是数字
            .filter(id => !isNaN(id) && id !== me); // 去掉自己和无效值
    }

    // 如果是空的则返回不允许创建群聊
    if (safeMemberIds.length === 0 && type !== 'DIRECT') {
        return c.fail(401,"用户为空")
    }

    //判断是否存在无效用户
    if (safeMemberIds.length > 0) {
        const result = await db.select({value: count()}).from(users).where(inArray(users.id,safeMemberIds)).get()
        if (result && result.value !== safeMemberIds.length ) {
            return c.fail(401,"包含无效的用户 ID")
        }
    }

    if (type === 'DIRECT') {
        const targetUserId = memberIds[0];
        const m2 = aliasedTable(members, 'm2');
        const existingRoom = await db.select({ id: rooms.id })
            .from(rooms)
            .innerJoin(members, eq(rooms.id, members.roomId))
            .where(and(
                eq(rooms.type, 'DIRECT'),
                eq(members.userId, me), // 我在里面
                exists(
                    db.select().from(m2).where(
                        and(
                            eq(m2.roomId, rooms.id),
                            eq(m2.userId, targetUserId),
                        )
                    )
                )
            ))
            .get();
        if (existingRoom) {
            return c.success({ id: existingRoom.id, isNew: false });
        }
    }

    const roomId = crypto.randomUUID();

    let finalName = name;
    if (!finalName && type === 'GROUP') {
        const previewMemberIds = [me, ...safeMemberIds].slice(0, 3);

        // 2. 查库获取这些人的名字
        const previewUsers = await db.select({ username: users.username })
            .from(users)
            .where(inArray(users.id, previewMemberIds))
            .all(); // .all() 返回数组

        finalName = previewUsers.map(u => u.username).join(', ');
        if (!finalName) finalName = '群聊';
    }

    await db.batch([
        db.insert(rooms).values({ id: roomId, type, name : finalName, ownerId: me }),
        db.insert(members).values([
            { roomId, userId: me, role: 'OWNER' },
            ...safeMemberIds.map((uid: number) => ({ roomId, userId: uid, role: 'MEMBER' as const }))
        ])
    ]);
    return c.success({ id: roomId , isNew: true });
});


/**
 * 获取我的消息列表 (会话列表)
 */
app.get('/list', async (c) => {
    const db = drizzle(c.env.D1Databases);
    const me = c.get('user').id; // 假设中间件已注入 user { id: number }

    // 1. 查出我参与的所有房间
    const myRooms = await db.select({
        id: rooms.id,
        name: rooms.name,
        type: rooms.type,
        createdAt: rooms.createdAt,
    })
        .from(members)
        .innerJoin(rooms, eq(members.roomId, rooms.id))
        .where(eq(members.userId, me))
        .all();

    // 2. 丰富信息 (处理私聊名字 + 最后一条消息)
    const enrichedRooms = await Promise.all(myRooms.map(async (room) => {
        let displayName = room.name;

        // --- 逻辑修正：只针对私聊处理名字 ---
        if (room.type === 'DIRECT') {
            // 找出这个房间里，userId != me 的那个成员
            const otherUser = await db.select({
                username: users.username,
            })
                .from(members)
                .innerJoin(users, eq(members.userId, users.id))
                .where(and(
                    eq(members.roomId, room.id),
                    ne(members.userId, me)
                ))
                .get();

            if (otherUser) {
                displayName = otherUser.username;
            } else {
                displayName = "未知用户";
            }
        }

        // 3. 查最后一条消息 (可选，建议加上)
        const lastMsg = await db.select({
            content: messages.content,
            createdAt: messages.createdAt,
            senderName: messages.senderName,
            type: messages.type
        })
            .from(messages)
            .where(eq(messages.roomId, room.id))
            .orderBy(desc(messages.createdAt)) // 假设 messages 表有 createdAt 字段
            .limit(1)
            .get();

        return {
            id: room.id,
            name: displayName,
            type: room.type,
            lastMessage: lastMsg ? {
                content: lastMsg.content,
                sender: lastMsg.senderName,
                time: lastMsg.createdAt,
                type: lastMsg.type
            } : null,
            // 排序时间：有消息按消息时间，无消息按房间创建时间
            sortTime: lastMsg ? new Date(lastMsg.createdAt).getTime() : new Date(room.createdAt).getTime()
        };
    }));

    // 4. 按时间倒序 (新消息置顶)
    enrichedRooms.sort((a, b) => b.sortTime - a.sortTime);

    return c.success(enrichedRooms);
});


/**
 *  退出群聊 (包含自动群主转移逻辑)
 */
app.post('/:roomId/leave', async (c) => {
    const db = drizzle(c.env.D1Databases);
    const me = c.get('user').id;
    const roomId = c.req.param('roomId');

    const room = await db.select().from(rooms).where(eq(rooms.id, roomId)).get();
    if (!room) return c.fail(404,"聊天不存在");

    // 私聊不允许处理 避免数据混乱 仅前端处理隐藏
    if (room.type === 'DIRECT') {
        return c.fail(  400,"私聊会话无法退出，请使用删除会话功能");
    }

    // 如果是群主退出
    if (room.ownerId === me) {
        // 寻找下一个加入时间最早的成员
        const nextOwner = await db.select().from(members).where(and(eq(members.roomId, roomId), ne(members.userId, me))).orderBy(asc(members.joinedAt)).limit(1).get();

        if (!nextOwner) {
            // 无人接手，解散
            await db.delete(rooms).where(eq(rooms.id, roomId));
            return c.json({ success: true, msg: "Disbanded" });
        }
        // 转移 + 退出
        await db.batch([
            db.update(rooms).set({ ownerId: nextOwner.userId }).where(eq(rooms.id, roomId)),
            db.update(members).set({ role: 'OWNER' }).where(and(eq(members.roomId, roomId), eq(members.userId, nextOwner.userId))),
            db.delete(members).where(and(eq(members.roomId, roomId), eq(members.userId, me)))
        ]);
    } else {
        // 普通成员直接退出
        await db.delete(members).where(and(eq(members.roomId, roomId), eq(members.userId, me)));
    }
    return c.success();
});


app.post('/:roomId/join', async (c) => {
    const db = drizzle(c.env.D1Databases);
    const me = c.get('user').id;
    const roomId = c.req.param('roomId');

    // 1. 检查房间是否存在且类型是 group
    const room = await db.select().from(rooms)
        .where(and(eq(rooms.id, roomId), eq(rooms.type, 'GROUP'))) // 只能加群，不能强行加私聊
        .get();

    if (!room) {
        return c.fail( 404,"群组不存在或类型错误");
    }

    // 2. 检查是否已经是成员
    const isMember = await db.select({ role: members.role })
        .from(members)
        .where(and(eq(members.roomId, roomId), eq(members.userId, me)))
        .get();

    if (isMember) {
        return c.fail(400,"你已经是该群成员");
    }

    // 3. 插入成员记录
    // 默认角色为 MEMBER
    try {
        await db.insert(members).values({
            roomId: roomId,
            userId: me,
            role: 'MEMBER',
            joinedAt: new Date()
        });

        return c.success({roomId: room.id, name: room.name });
    } catch (e) {
        console.error("Join group failed", e);
        return c.fail(500,"加入失败，请稍后重试");
    }
});

/**
 * 历史聊天记录
 */
app.get('/:roomId/messages', async (c) => {
    const db = drizzle(c.env.D1Databases);
    const me = c.get('user').id;
    const roomId = c.req.param('roomId');

    // 1. 分页参数解析
    const rawCursor = c.req.query('cursor');
    const cursorId = rawCursor ? decodeCursor(rawCursor) : null;
    const limit = Number(c.req.query('limit')) || 20;

    // 2. 权限检查 (必须是房间成员才能看)
    // 这一步也可以用中间件做，或者在这里简单查一下
    const isMember = await db.select({ id: members.userId })
        .from(members)
        .where(and(eq(members.roomId, roomId), eq(members.userId, me)))
        .get();

    if (!isMember) return c.fail(403,"无权访问");

    // 4. 执行查询
    const history = await db.select()
        .from(messages)
        .where(cursorId ? and(eq(messages.roomId, roomId), lt(messages.id, cursorId)) : eq(messages.roomId, roomId))
        .orderBy(desc(messages.id)) // 必须倒序，取最新的 N 条
        .limit(limit)
        .all();

    // 5. 返回结果
    const reversedHistory = history.reverse();
    const nextCursor = history.length > 0 ? encodeCursor(history[0].id) : null;
    return c.success({
        list: reversedHistory,
        pagination: {
            nextCursor,
            hasMore: history.length === limit
        }
    });
});

export default app;
