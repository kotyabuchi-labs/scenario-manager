import { isNil } from 'ramda';

type StoredImage = { key: string; uploaded: Date };

/** 一覧だけができる、偽の R2 のバケット。R2 と同じく、キーの順に limit 件ずつ返す */
export const createFakeImageBucket = (images: StoredImage[] = []) => {
  let isBroken = false;
  const list = async ({
    prefix = '',
    limit = 1000,
    cursor,
  }: R2ListOptions = {}) => {
    if (isBroken) throw new Error('R2 の一覧に失敗しました');
    const matched = images
      .filter(({ key }) => key.startsWith(prefix))
      .toSorted((a, b) => (a.key < b.key ? -1 : 1));
    const start = isNil(cursor) ? 0 : Number(cursor);
    const end = start + limit;
    const objects = matched.slice(start, end);
    return end < matched.length
      ? { objects, truncated: true, cursor: String(end) }
      : { objects, truncated: false };
  };
  return {
    bucket: { list } as unknown as R2Bucket,
    /** 以降の一覧を失敗させる */
    breakDown: () => {
      isBroken = true;
    },
  };
};
