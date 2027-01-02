import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { csrf } from 'hono/csrf';
import { HTTPException } from 'hono/http-exception';

import { api } from './api';

import { getAppLogger } from '@/lib/logger';

const INTERNAL_ERROR = 500;
/** いちばん大きい要求（フィードバックの画像2枚と文章）が収まる大きさ */
const MAX_BODY_BYTES = 6 * 1024 * 1024;

/**
 * ブラウザからの要求を受ける、一番外側のアプリ。どの API にも共通の扱いをここで済ませる。
 * 処理の中で投げられた例外は記録し、内部の事情を含まない応答に替える。結果の形ではないので、画面は「応答が無かった」ときと同じに扱う。
 */
export const app = new Hono()
  // 要求の URL のホストは起動のしかたで変わるので、ブラウザが付けた Host と比べる
  .use(
    csrf({
      origin: (origin, c) => URL.parse(origin)?.host === c.req.header('host'),
    }),
  )
  .use(bodyLimit({ maxSize: MAX_BODY_BYTES }))
  .use((c, next) => {
    // ログインしている人ごとに違う内容を、途中の経路に残さない
    c.header('Cache-Control', 'private, no-store');
    return next();
  })
  .route('/', api)
  .onError((error, c) => {
    const logger = getAppLogger(['app', 'api']);
    if (error instanceof HTTPException) {
      logger.warn`${c.req.method} ${c.req.path} の要求を断りました（${error.status}）: ${error.cause}`;
      return error.getResponse();
    }
    logger.error`${c.req.method} ${c.req.path} の処理に失敗しました: ${error}`;
    return c.json({ error: '要求を処理できませんでした' }, INTERNAL_ERROR);
  });
