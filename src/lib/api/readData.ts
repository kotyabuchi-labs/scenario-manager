import { readResult } from './readResult';

import type { ClientResponse } from 'hono/client';
import type { Result } from '@/types/result';

/** 読み取りが失敗したときの例外。理由ごとに表示を変えるときは、画面の error.spa.tsx で failure を見る。 */
export class ReadFailure extends Error {
  constructor(readonly failure: unknown) {
    super('データを取得できませんでした');
  }
}

/**
 * 画面の読み取りを useSuspenseQuery に渡す形。`queryFn: () => readData(api.….$get(…))` と書く。
 * 失敗は例外にするので、画面の error.spa.tsx（再試行の付いた知らせ）が必ず受ける。
 */
export const readData = async <Data>(
  response: Promise<ClientResponse<Result<Data, unknown>, number, 'json'>>,
): Promise<Data> => {
  const result = await readResult(response);
  if (!result.success) throw new ReadFailure(result.error);
  return result.data;
};
