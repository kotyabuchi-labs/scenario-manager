import { isNil } from 'ramda';

import type { Database } from '@/db/types';

type TableName = keyof Database['public']['Tables'];
type QueryRow = Record<string, unknown>;
type QueryError = { message: string } | null;
type Query = Promise<{ data: QueryRow[] | null; error: QueryError }> & {
  eq: (column: string, value: string) => Query;
  in: (column: string, values: string[]) => Query;
  maybeSingle: () => Promise<{ data: QueryRow | null; error: QueryError }>;
  order: () => Query;
};

/** 読み取りに失敗させる表。`表.列` なら、その列を読む問い合わせだけが失敗する */
type FailingRead = TableName | `${TableName}.${string}`;

type ScheduleRows = Partial<Record<TableName, QueryRow[]>>;

const queryFor = (rows: QueryRow[], error: QueryError): Query =>
  Object.assign(Promise.resolve({ data: isNil(error) ? rows : null, error }), {
    eq: (column: string, value: string) =>
      queryFor(
        rows.filter((row) => row[column] === value),
        error,
      ),
    in: (column: string, values: string[]) =>
      queryFor(
        rows.filter((row) => values.some((value) => row[column] === value)),
        error,
      ),
    maybeSingle: async () => ({
      data: isNil(error) ? (rows[0] ?? null) : null,
      error,
    }),
    order: () => queryFor(rows, error),
  });

/** 日程調整の取得が読む表だけを持つ、`createDbClient` の戻り値の代わり。 */
export const createScheduleDb = (
  rows: ScheduleRows,
  failing: readonly FailingRead[] = [],
) => ({
  from: (table: TableName) => ({
    select: (columns: string) =>
      queryFor(
        rows[table] ?? [],
        failing.includes(table) ||
          columns
            .split(', ')
            .some((column) => failing.includes(`${table}.${column}`))
          ? { message: `connection refused: ${table}` }
          : null,
      ),
  }),
});

export type { FailingRead, ScheduleRows, TableName };
