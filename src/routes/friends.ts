import { Hono } from 'hono';
import { drizzle } from 'drizzle-orm/d1';
import { eq, and, or } from 'drizzle-orm';
import { friendships, users } from '../db/schema';
import { authMiddleware } from '../lib/auth';

const app = new Hono<{ Bindings: any, Variables: { user: any } }>();
app.use('*', authMiddleware);

// 添加好友
// 添加好友
app.post('/add', async (c) => {
    const db = drizzle(c.env.D1Databases);
    const me = c.get('user').id;
    const { friendId } = await c.req.json();

    if (me === friendId) {
        return c.json({ error: "不能添加自己为好友" }, 400);
    }

    // 1. 检查是否已经是好友 (检查任意方向即可，因为我们保证总是成对出现)
    // 或者为了保险，检查两个方向
    const existing = await db.select().from(friendships).where(
        or(
            and(eq(friendships.userId, me), eq(friendships.friendId, friendId)),
            and(eq(friendships.userId, friendId), eq(friendships.friendId, me))
        )
    ).get();

    if (existing) return c.fail(400,"已是好友");

    // 2. 双向插入 (使用 D1 的 Batch 批量执行，或者 Promise.all)
    // 状态建议先设为 'ACCEPTED' (如果是直接添加)
    // 事务性：最好放在 db.batch 中保证原子性
    try {
        await db.batch([
            db.insert(friendships).values({ userId: me, friendId, status: 'ACCEPTED', createdAt: new Date() }),
            db.insert(friendships).values({ userId: friendId, friendId: me, status: 'ACCEPTED', createdAt: new Date() })
        ]);

        return c.success({ success: true, message: "添加成功" });
    } catch (e) {
        return c.fail( 500,"添加失败");
    }
});


// 获取好友列表
app.get('/list', async (c) => {
    const db = drizzle(c.env.D1Databases);
    const me = c.get('user').id;
    const list = await db.select({ id: users.id, username: users.username })
        .from(friendships)
        .innerJoin(users, eq(friendships.friendId, users.id))
        .where(eq(friendships.userId, me)).all();
    return c.success(list);
});

//删除好友
app.post('/delete', async (c) => {
    const db = drizzle(c.env.D1Databases);
    const me = c.get('user').id;
    const { friendId } = await c.req.json();
    if (!friendId) return c.fail( 400,"缺少 friendId");
    const deleted = await db.delete(friendships)
        .where(
            or(
                and(eq(friendships.userId, me), eq(friendships.friendId, friendId)),
                and(eq(friendships.userId, friendId), eq(friendships.friendId, me))
            )
        )
        .returning();
    if (deleted.length === 0) {
        return c.fail( 404,"你们不是好友或已删除");
    }
    return c.success(null,"删除好友成功");
});

export default app;
