import { customAlphabet } from "nanoid";
import { drizzle } from 'drizzle-orm/d1';
import {eq, desc, count, like} from 'drizzle-orm';
import { images } from '../db/schema';
import {Hono} from "hono";
import {Bindings} from "../types";

// ==========================================
// 处理文件上传
// ==========================================
const filesRoute = new Hono<{ Bindings: Bindings }>()
const generateId = customAlphabet('abcdefghijkmnpqrstuvwxyz23456789', 8)

/**
 * 返回文件类型
 * @param filename
 */
function getFileExtension(filename: string): string {
    const lastDotIndex = filename.lastIndexOf('.');
    return lastDotIndex === -1 ? '' : filename.substring(lastDotIndex);
}

/**
 *  核心：根据环境动态生成下载链接
 * @param c
 * @param key
 */
function getDownloadUrl(c: any, key: string) {
    const host = c.req.header('host') || '';
    const isLocal = host.includes('localhost') || host.includes('127.0.0.1');

    if (!isLocal) {
        const domain = c.env.R2_DOMAIN || '';
        const cleanDomain = domain.replace(/\/$/, '');
        return `${cleanDomain}/${key}`
    }

    return `${new URL(c.req.url).origin}/raw/${key}`
}


/**
 * 1. [查] 获取图片列表
 */
filesRoute.get('/', async (c) => {
    try {
        const db = drizzle(c.env.D1Databases);

        // 1. 获取分页参数
        const page = Math.max(1, Number(c.req.query('page')) || 1);
        const limit = Math.max(1, Number(c.req.query('limit')) || 50);
        const offset = (page - 1) * limit;

        // 2. 获取筛选参数 (image | video)
        const typeFilter = c.req.query('type'); // "image" or "video"

        // 3. 构建 where 条件
        // 如果有 type 参数，就生成 like(mimeType, "image%")
        const whereClause = typeFilter
            ? like(images.mimeType, `${typeFilter}%`)
            : undefined;

        // 4. 并行查询 (带上 where 条件)
        const [data, totalResult] = await Promise.all([
            db.select()
                .from(images)
                .where(whereClause) // <--- 应用筛选
                .orderBy(desc(images.createdAt))
                .limit(limit)
                .offset(offset)
                .all(),

            db.select({ total: count() })
                .from(images)
                .where(whereClause) // <--- 总数也要应用同样的筛选
        ]);

        const totalCount = totalResult[0].total;

        const processedData = data.map(item => ({
            ...item,
            url: getDownloadUrl(c, item.key)
        }));

        return c.success({
            pagination: {
                page,
                limit,
                totalCount,
                totalPages: Math.ceil(totalCount / limit),
                hasNextPage: page < Math.ceil(totalCount / limit),
            },
            list: processedData
        })
    } catch (err) {
        return c.fail(500, (err as Error).message)
    }
})

/**
 * 2. [增] 上传图片
 */
filesRoute.post('/upload', async (c) => {
    const newFileName = `${generateId()}`;
    try {
        const body = await c.req.parseBody()
        const file = body['file']

        if (!file || !(file instanceof File)) {
            return c.fail(400,'请上传文件')
        }

        const ext = getFileExtension(file.name);
        const finalFileName = `${generateId()}${ext}`;

        // 1. 写入 R2
        await c.env.MY_BUCKET.put(finalFileName, file, {
            httpMetadata: { contentType: file.type },
        })

        // 2. 写入数据库
        try {
            const db = drizzle(c.env.D1Databases);
            await db.insert(images).values({
                key: finalFileName,
                mimeType: file.type,
                size: file.size,
            }).run();
        } catch (dbError) {
            console.error('DB Insert Failed, rolling back R2 file:', finalFileName);
            await c.env.MY_BUCKET.delete(finalFileName);
            throw dbError;
        }

        return c.success({
            key: finalFileName,
            url: getDownloadUrl(c, finalFileName), // 返回动态生成的 url
        },"上传成功")

    } catch (err) {
        return c.fail(500, (err as Error).message)
    }
})


/**
 * 3. [删] 删除图片
 */
filesRoute.delete('/:key', async (c) => {
    try {
        const key = c.req.param('key')
        const db = drizzle(c.env.D1Databases);

        await Promise.all([
            c.env.MY_BUCKET.delete(key),
            db.delete(images).where(eq(images.key, key)).run()
        ]);

        return c.success({  message: `已删除` })
    } catch (err) {
        return c.fail(500, (err as Error).message)
    }
})


export default filesRoute