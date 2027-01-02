import type { ClientResponse } from 'hono/client';
import type { Result } from '@/types/result';

const isResult = (body: unknown) =>
  typeof body === 'object' && body !== null && 'success' in body;

/**
 * API の応答を Result で受け取る。
 * 結果の形でない応答（回数の制限・サーバーの障害など）は、できたかどうかが分からないので例外にする。
 * 保存では confirmSave が、応答が届かなかったときと同じように送り直す。
 */
export const readResult = async <Answer extends Result<unknown, unknown>>(
  response: Promise<ClientResponse<Answer, number, 'json'>>,
): Promise<Answer> => {
  const answer = await response;
  const body = await answer.json();
  if (!isResult(body))
    throw new Error(`API が結果を返しませんでした（${answer.status}）`);
  return body;
};
