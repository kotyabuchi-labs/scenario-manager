import { readResult } from './readResult';
import { forgetHiddenScreens } from './screenQuery';

import type { ClientResponse } from 'hono/client';
import type { useRouter } from 'next/navigation';
import type { Result } from '@/types/result';

type SaveOptions = {
  /**
   * 保存できたあとに、画面に残る古い表示を取り直す相手。忘れないよう、必ず書く。
   * 表示を呼ぶ側で書き換えるときや、画面を移るときは none にする。
   */
  refetch: ReturnType<typeof useRouter> | 'none';
};

/** 保存や削除を送る。`save(api.….$put(…), { refetch: … })` の形で、呼び出しを直接書く。 */
export const save = async <Answer extends Result<unknown, unknown>>(
  response: Promise<ClientResponse<Answer, number, 'json'>>,
  { refetch }: SaveOptions,
): Promise<Answer> => {
  const result = await readResult(response);
  if (result.success) {
    forgetHiddenScreens();
    if (refetch !== 'none') refetch.refresh();
  }
  return result;
};
