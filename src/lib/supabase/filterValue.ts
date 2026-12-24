/** PostgREST の or() などに埋め込む値を、記号が条件の区切りと解釈されないよう引用する。 */
export const quoteFilterValue = (value: string) =>
  `"${value.replace(/[\\"]/g, '\\$&')}"`;
