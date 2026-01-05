import { Hono } from 'hono'
import { renderer } from './renderer'
import { contextExtended } from './lib/context'
import {bearerAuth} from "hono/bearer-auth";
import filesRoute from "./routes/files";

import authRoutes from './routes/auth';
import roomRoutes from './routes/rooms';
import friendRoutes from './routes/friends';
import { ChatRoom } from './do/ChatRoom'; // 必须导入
import { UserInbox } from './do/UserInbox';
import {verify} from "hono/jwt";
import {drizzle} from "drizzle-orm/d1";
import {members} from "./db/schema";
import {and, eq} from "drizzle-orm";
import {Bindings} from "./types";
import frontend from "./routes/frontend";

const app = new Hono<{Bindings: Bindings}>()
app.use('*', contextExtended)
app.use(renderer)
const secretToken = (c: any) => c.env.API_SECRET || 'uDtTHJo546TrN0OU'

/**
 * [查] 本地开发专用代理接口
 * 只有本地开发才会用到这个接口。
 * 线上环境如果用户访问这个接口，也会生效，但你可以选择禁用它。
 */
app.get('/raw/:key', async (c) => {
    const key = c.req.param('key')
    // @ts-ignore
    const object = await c.env.MY_BUCKET.get(key)
    if (!object) return c.text('Not Found', 404)

    const headers = new Headers()
    object.writeHttpMetadata(headers)
    headers.set('etag', object.httpEtag)
    return new Response(object.body, { headers })
})

// 【文件路由】
app.use('/files/*', (c, next) => {
    const auth = bearerAuth({ token: secretToken(c) })
    return auth(c, next)
})
app.route('/files', filesRoute)


// 从这开始新的代码
// 挂载路由
app.route('/api/auth', authRoutes);
app.route('/api/rooms', roomRoutes);
app.route('/api/friends', friendRoutes);
app.route('/', frontend);

// WebSocket 1: 房间聊天 (用于聊天页面)
app.get('/ws/room', async (c) => {
    if (c.req.header('Upgrade') !== 'websocket') return c.text('Upgrade expected', 426);
    const { roomId, token } = c.req.query();

    let user;
    try { user = await verify(token, c.env.JWT_SECRET); } catch { return c.text('未授权', 401); }

    // 关键权限检查：用户必须是该房间成员才能连接
    const db = drizzle(c.env.D1Databases);
    const isMember = await db.select().from(members)
        .where(and(eq(members.roomId, roomId), eq(members.userId, user.id as number))).get();
    if (!isMember) return c.text('Forbidden', 403);
    // 转发给对应的 ChatRoom DO
    const id = c.env.CHAT_ROOM.idFromName(roomId);
    const stub = c.env.CHAT_ROOM.get(id);
    const req = new Request(c.req.raw);
    // 将鉴权后的用户信息传递给 DO，避免 DO 再次查库
    req.headers.set('X-User-Data', JSON.stringify(user));
    req.headers.set('X-Room-Id', roomId);
    return stub.fetch(req);
});


// WebSocket 2: 信箱通知 (用于列表页面)
app.get('/ws/inbox', async (c) => {
    if (c.req.header('Upgrade') !== 'websocket') return c.text('Upgrade expected', 426);
    const { token } = c.req.query();

    let user;
    try { user = await verify(token, c.env.JWT_SECRET); } catch { return c.text('Unauthorized', 401); }

    console.log(user)
    // 转发给对应的 UserInbox DO (以 UserId 为键)
    // @ts-ignore
    const id = c.env.USER_INBOX.idFromName(user.id.toString());
    const stub = c.env.USER_INBOX.get(id);
    return stub.fetch(c.req.raw);
});

export { ChatRoom, UserInbox };

export default app
