import { splitEvery } from 'ramda';

import { err, ok, type Result } from '@/types/result';

import type {
  PostgrestError,
  PostgrestSingleResponse,
} from '@supabase/supabase-js';

/** DB の API が1回に返す行数の上限 */
export const READ_PAGE_SIZE = 1000;

/** 1回の問い合わせで絞り込みに渡す ID の数。URL が長くなりすぎないように分ける */
export const QUERY_ID_CHUNK = 100;

/** 問い合わせ1回分ずつに ID を分ける。 */
export const chunkIds = (ids: readonly string[]) =>
  splitEvery(QUERY_ID_CHUNK, ids);

/**
 * 1回に返る行数の上限を超えても取りこぼさないよう、続きが無くなるまで読む。
 * 読む途中で行の順が変わらないよう、readPage では重複しない列まで並び順を決める。
 */
export const readAllRows = async <Row>(
  readPage: (
    from: number,
    to: number,
  ) => PromiseLike<PostgrestSingleResponse<Row[]>>,
): Promise<Result<Row[], PostgrestError>> => {
  const rows: Row[] = [];
  for (let from = 0; ; from += READ_PAGE_SIZE) {
    const { data, error } = await readPage(from, from + READ_PAGE_SIZE - 1);
    if (error) return err(error);
    rows.push(...data);
    if (data.length < READ_PAGE_SIZE) return ok(rows);
  }
};

/** ID で絞る行を、ID を分けながらすべて読む。並び順がそろうのは、同じ分けの中だけ。 */
export const readAllRowsByIds = async <Row>(
  ids: readonly string[],
  readPage: (
    ids: string[],
    from: number,
    to: number,
  ) => PromiseLike<PostgrestSingleResponse<Row[]>>,
): Promise<Result<Row[], PostgrestError>> => {
  const rows: Row[] = [];
  for (const chunk of chunkIds(ids)) {
    const result = await readAllRows((from, to) => readPage(chunk, from, to));
    if (!result.success) return result;
    rows.push(...result.data);
  }
  return ok(rows);
};
