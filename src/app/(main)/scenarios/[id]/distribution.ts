import { isNil } from 'ramda';

const BOOTH_HOST = 'booth.pm';

/** 配布 URL のホストから出典名を判定し、配布ページのリンクを返す。 */
export const getDistributionSource = (
  distributeUrl: string | null,
): { label: string; url: string } | null => {
  if (isNil(distributeUrl)) return null;

  let url: URL;
  try {
    url = new URL(distributeUrl);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  const { hostname, href } = url;
  if (hostname === BOOTH_HOST || hostname.endsWith(`.${BOOTH_HOST}`)) {
    return { label: 'BOOTH', url: href };
  }
  if (hostname === 'talto.cc') return { label: 'TALTO', url: href };
  return { label: '外部サイト', url: href };
};
