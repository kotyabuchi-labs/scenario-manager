import type { MiddlewareHandler } from 'hono';

/**
 * 登録済みの利用者でなくても呼んでよい API の宣言。
 * 何も宣言しない登録は、利用者の確認（getCurrentViewer・getCurrentUserId）を通らないと、台帳の検査が止める。
 */
export const allowGuest: MiddlewareHandler = (_, next) => next();
