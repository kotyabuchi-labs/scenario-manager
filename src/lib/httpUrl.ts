/** http・https の絶対 URL なら読み取った結果を、それ以外（javascript: や相対パスなど）なら null を返す。 */
export const parseHttpUrl = (value: string): URL | null => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
};
