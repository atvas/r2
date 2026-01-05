import { sign, verify } from 'hono/jwt';

// PBKDF2 密码哈希算法 (比 bcrypt 更适合 Worker 环境)
export async function hashPassword(password: string, salt: string) {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), { name: "PBKDF2" }, false, ["deriveBits", "deriveKey"]);
    const key = await crypto.subtle.deriveKey(
        { name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" },
        keyMaterial, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]
    );
    return Array.from(new Uint8Array(
        (await crypto.subtle.exportKey("raw", key)) as ArrayBuffer
    )).map(b => b.toString(16).padStart(2, '0')).join('');
}

// 生成随机盐值
export function generateSalt() {
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

// Hono 中间件：JWT 校验
export async function authMiddleware(c: any, next: any) {
    const token = c.req.header('Authorization')?.split(' ')[1];
    if (!token) return c.json({ error: "Unauthorized" }, 401);
    try {
        const payload = await verify(token, c.env.JWT_SECRET);
        c.set('user', payload); // 将用户信息注入 Context
        await next();
    } catch {
        return c.json({ error: "Invalid Token" }, 401);
    }
}
