/**
 * Node のヘッダー上限（16 KB）と Cloudflare の URL 上限を超えないよう、
 * Next.js が使うヘッダーや詳細画面のパスの分を差し引いたクエリの上限。
 */
export const MAX_SEARCH_QUERY_LENGTH = 8000;

export const SEARCH_QUERY_TOO_LONG_MESSAGE =
  '検索条件が多すぎます。条件をいくつか外してから、もう一度お試しください。';

/** エンコード済みのクエリ文字列（先頭の「?」を除く）が上限を超えるか判定する。 */
export const isSearchQueryTooLong = (query: string): boolean =>
  query.length > MAX_SEARCH_QUERY_LENGTH;
