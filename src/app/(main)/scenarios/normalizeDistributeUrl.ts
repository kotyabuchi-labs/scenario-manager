/** 同じ配布URLを同じと見なせるよう、末尾の / を除く。 */
export const normalizeDistributeUrl = (url: string) => url.replace(/\/+$/, '');
