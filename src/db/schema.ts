import { sqliteTable, integer, text ,index ,primaryKey} from 'drizzle-orm/sqlite-core';
export const images = sqliteTable('images',{
    id: integer('id').primaryKey({ autoIncrement: true }),
    key: text('key').notNull().unique(), // R2 文件名
    size: integer('size'),
    mimeType: text('mime_type'),
    createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
})

// 用户表
export const users = sqliteTable('users', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    email: text('email').notNull().unique(),
    username: text('username').notNull(),
    passwordHash: text('password_hash').notNull(), // 存储加密后的密码
    salt: text('salt').notNull(),                  // 每个用户独立的盐值
    avatarUrl: text('avatar_url'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});

// 房间表 (私聊和群聊统一使用此表)
export const rooms = sqliteTable('rooms', {
    id: text('id').primaryKey(), // 使用 UUID
    type: text('type', { enum: ['DIRECT', 'GROUP'] }).notNull(), // 类型区分
    name: text('name'), // 群聊名称，私聊可为空
    ownerId: integer('owner_id').references(() => users.id, { onDelete: 'set null' }), // 群主
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});

// 成员关联表 (多对多)
export const members = sqliteTable('members', {
    roomId: text('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['OWNER', 'ADMIN', 'MEMBER'] }).default('MEMBER'),
    joinedAt: integer('joined_at', { mode: 'timestamp' }).notNull().defaultNow(),
}, (t) => ({
    pk: primaryKey({ columns: [t.roomId, t.userId] }), // 复合主键，防止重复加群
    userIdx: index('idx_members_user').on(t.userId),   // 优化“查询我的列表”速度
}));


// 消息表
export const messages = sqliteTable('messages', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    roomId: text('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    senderId: integer('sender_id').notNull(),
    senderName: text('sender_name').notNull(), // 冗余存名，防止用户改名后历史消息变动
    content: text('content').notNull(),
    type: text('type').default('TEXT'),        // 支持 TEXT, IMAGE, SYSTEM
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
}, (t) => ({
    roomTimeIdx: index('idx_msg_room_time').on(t.roomId, t.createdAt), // 优化历史记录分页加载
}));

// 好友关系表
export const friendships = sqliteTable('friendships', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    friendId: integer('friend_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').default('ACCEPTED'), // 可扩展 PENDING 状态
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
}, (t) => ({
    uniquePair: index('idx_friend_unique').on(t.userId, t.friendId), // 防止重复添加
}));