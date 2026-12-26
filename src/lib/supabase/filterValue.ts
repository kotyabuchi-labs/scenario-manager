/** PostgREST の or() などに埋め込む値を、記号が条件の区切りと解釈されないよう引用する。 */
export const quoteFilterValue = (value: string) =>
  `"${value.replace(/[\\"]/g, '\\$&')}"`;

/** 語を文字どおりに含む行を探す、PostgREST の演算子とパターンを作る。or() には quoteFilterValue で囲んで渡す。 */
export const containsFilter = (keyword: string) =>
  // PostgREST は ilike の * もワイルドカードにするため、* を含む語は正規表現でリテラル検索する。
  keyword.includes('*')
    ? {
        operator: 'imatch',
        pattern: keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      }
    : {
        operator: 'ilike',
        pattern: `%${keyword.replace(/[\\%_]/g, '\\$&')}%`,
      };
