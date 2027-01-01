import { isNil } from 'ramda';
import { ulid } from 'ulid';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { Result } from '@/types/result';

/**
 * 画面で決めた ID で、新しい行を送る。ほかの行と ID が重なって断られたら、振り直して1回だけ送り直す。
 * 最後に送った ID を、結果と一緒に返す。
 */
export const sendNewRow = async <Failure extends SaveFailure, Saved = void>(
  firstId: string,
  send: (id: string) => Promise<Result<Saved, Failure> | null>,
) => {
  let id = firstId;
  let hasRenumbered = false;
  while (true) {
    const result = await send(id);
    const isIdTaken =
      !isNil(result) && !result.success && 'isIdTaken' in result.error;
    if (!isIdTaken || hasRenumbered) return { id, result };
    id = ulid();
    hasRenumbered = true;
  }
};
