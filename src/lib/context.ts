import { MiddlewareHandler } from 'hono'
import { StatusCode } from 'hono/utils/http-status'

export const contextExtended: MiddlewareHandler = async (c, next) => {
    // 挂载 success 方法
    c.success = <T>(data?: T, message: string = 'Success') => {
        return c.json({
            success: true,
            code: 200,
            message,
            data,
        }, 200)
    }

    // 挂载 fail 方法
    c.fail = (code: StatusCode = 500, message: string = 'Internal Server Error', data?: any) => {
        return c.json({
            success: false,
            code,
            message,
            data,
        }, code as any)
    }

    await next()
}
