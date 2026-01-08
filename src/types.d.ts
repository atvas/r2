import 'hono'
import { StatusCode } from 'hono/utils/http-status'
import {Unstable_ASSETSBindingsOptions} from "wrangler";

declare module 'hono' {
    interface Context {
        success: <T>(data?: T, message?: string) => Response
        fail: (code: StatusCode, message: string, data?: any) => Response
    }
}

export interface Bindings {
    MY_BUCKET: R2Bucket;
    D1Databases: D1Database;
    R2_DOMAIN: string;
    CHAT_ROOM: DurableObjectNamespace;
    USER_INBOX: DurableObjectNamespace;
    JWT_SECRET: string;
    ASSETS: Fetcher;
}