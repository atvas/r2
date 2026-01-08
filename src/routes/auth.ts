import { Hono } from 'hono';
import { drizzle } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import { sign } from 'hono/jwt';
import { users } from '../db/schema';
import {hashPassword, generateSalt, authMiddleware} from '../lib/auth';
import {customAlphabet} from "nanoid";
const app = new Hono<{ Bindings: any ,Variables: { user: any } }>();
const generateId = customAlphabet('1234567890', 9)

app.use('/me', authMiddleware);

// 注册
app.post('/register', async (c) => {
    const db = drizzle(c.env.D1Databases);
    const { email, username, password } = await c.req.json();
    const salt = generateSalt();
    const hash = await hashPassword(password, salt);
    try {
        const [user] = await db.insert(users).values({id: Number(generateId()), email, username, passwordHash: hash, salt}).returning();
        return c.success({ id: user.id },"注册成功");
    } catch { return c.fail(400, "用户已存在"); }
});


// 登录
app.post('/login', async (c) => {
    const db = drizzle(c.env.D1Databases);
    const { email, password } = await c.req.json();
    const user = await db.select().from(users).where(eq(users.email, email)).get();

    if (!user || await hashPassword(password, user.salt) !== user.passwordHash) {
        return c.fail(401, "凭据无效");
    }
    const token = await sign({ id: user.id, username: user.username, exp: Math.floor(Date.now()/1000)+864000000 }, c.env.JWT_SECRET);
    return c.json({ token, user: { id: user.id, username: user.username , avatarUrl: user.avatarUrl,createdAt: user.createdAt,email : user.email} });
});

// 用户信息
app.get('/me', async (c) => {
    const db = drizzle(c.env.D1Databases);
    const me = c.get('user').id;
    const user = await db.select({
        id : users.id,
        email : users.email,
        username: users.username,
        avatarUrl: users.avatarUrl,
        createdAt: users.createdAt,
    }).from(users).where(eq(users.id, me)).get();
    return c.success(user)
})

export default app;
