import { isNil } from 'ramda';
import { z } from 'zod';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/db/types';

const rowsSchema = z.array(z.record(z.string(), z.unknown()));

/**
 * 列の値が ids のどれかに当たる行を、1回の要求でまとめて読む。
 * PostgREST は上限（max_rows）を超えた行を黙って切るので、数えた件数と合わなければ失敗にする。ids に無い値の行が返ったときも同じ。
 */
export const readRowsIn = async (
  client: SupabaseClient<Database>,
  table: keyof Database['public']['Tables'],
  column: string,
  ids: readonly string[],
) => {
  const { data, error, count } = await client
    .from(table)
    .select('*', { count: 'exact' })
    .in(column, [...new Set(ids)]);
  if (!isNil(error)) throw new Error('fixtureの行を読めません。');
  const rows = rowsSchema.parse(data);
  if (
    count !== rows.length ||
    rows.some((row) => !ids.some((id) => id === row[column]))
  )
    throw new Error('fixtureの行を過不足なく読めませんでした。');
  return rows;
};
