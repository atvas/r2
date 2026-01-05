import Sqids from 'sqids';
import {customAlphabet} from "nanoid";

const sqids = new Sqids({
    minLength: 16,
    alphabet: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
});

export const encodeCursor = (id: number): string => {
    // 将数字 ID 转为字符串 (如 100 -> "86rfOx2b")
    return sqids.encode([id]);
};

export const decodeCursor = (cursor: string): number | null => {
    try {
        const numbers = sqids.decode(cursor);
        // 如果解出来是空数组，说明 cursor 无效
        return numbers.length > 0 ? numbers[0] : null;
    } catch {
        return null;
    }
};

/**
 * 返回随机id
 * @param size
 */
export const randomID= customAlphabet('abcdefghijkmnpqrstuvwxyz23456789', 8)
export const randomNumberID = customAlphabet('1234567890', 8)
