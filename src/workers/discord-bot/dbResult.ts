import { err, ok, type Result } from '@/types/result';

/**
 * 判定の材料にする明細（参加者・提出状況・ユーザー）の取得上限。
 * これに達したら欠落の可能性があるため失敗扱いにする（誤った通知・権限付与を防ぐ）。
 */
export const MAX_DETAIL_ROWS = 1000;

type QueryResult<T> = { data: T[] | null; error: { message: string } | null };

/** Supabase の結果を Result に変換する（例外も Result に寄せる） */
export const toResult = async <T>(
  query: PromiseLike<QueryResult<T>>,
): Promise<Result<T[]>> => {
  try {
    const { data, error } = await query;
    if (error) return err(new Error(error.message));
    return ok(data ?? []);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('DB 呼び出しで例外'));
  }
};

/** 明細を上限付きで取得し、上限に達したら不完全として失敗にする */
export const toCompleteResult = async <T>(
  query: PromiseLike<QueryResult<T>>,
): Promise<Result<T[]>> => {
  const result = await toResult(query);
  if (result.success && result.data.length >= MAX_DETAIL_ROWS) {
    return err(new Error(`取得件数が上限 ${MAX_DETAIL_ROWS} 件に達しました`));
  }
  return result;
};

/** 更新・削除など、結果の行を使わない操作を Result に変換する */
export const toVoidResult = async (
  query: PromiseLike<{ error: { message: string } | null }>,
): Promise<Result<void>> => {
  try {
    const { error } = await query;
    if (error) return err(new Error(error.message));
    return ok(undefined);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('DB 呼び出しで例外'));
  }
};
