import { Hono } from 'hono';
import { hc } from 'hono/client';

import { type Api, api as routes } from '@/server/api';

/**
 * 本物の登録（src/server/api.ts）を、通信せずにその場で呼ぶ。
 * URL・送る内容の検査・処理とのつながりは本物のまま、処理（actions.ts）だけを各テストと Story が差し替える。
 * ファイルは通信用の形に直さずに渡す（jsdom の File は、Node の Request では送れない）。
 */
export const { api } = hc<Api>('/', {
  fetch: async (url: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body;
    if (!(body instanceof FormData))
      return routes.request(String(url), init ?? {});
    return new Hono()
      .use(async (c, next) => {
        c.req.bodyCache.formData = body;
        await next();
      })
      .route('/', routes)
      .request(String(url), {
        method: init?.method ?? 'POST',
        headers: { 'Content-Type': 'multipart/form-data' },
      });
  },
});
