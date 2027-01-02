import { isNil } from 'ramda';

type Operation = 'put' | 'get' | 'delete' | 'list';
type StoredObject = { body: Uint8Array<ArrayBuffer>; contentType: string };

const objects = new Map<string, StoredObject>();
const failures: { operation: Operation; skip: number }[] = [];

/** 失敗させる予約があれば、R2 が応答しないときと同じく例外を投げる。 */
const failIfReserved = (operation: Operation) => {
  const index = failures.findIndex((entry) => entry.operation === operation);
  const reserved = failures[index];
  if (isNil(reserved)) return;
  if (reserved.skip > 0) {
    reserved.skip -= 1;
    return;
  }
  failures.splice(index, 1);
  throw new Error(`R2の${operation}に失敗しました`);
};

/**
 * 統合テストで R2 の代わりに使う、メモリー上のバケット。
 * アプリが使う put・get・list・delete だけを持ち、保存先より上（src/lib/storage）は実物を使う。
 */
export const integrationBucket = {
  put: async (
    key: string,
    value: ArrayBuffer,
    options: { httpMetadata: { contentType: string } },
  ) => {
    failIfReserved('put');
    objects.set(key, {
      body: new Uint8Array(value.slice(0)),
      contentType: options.httpMetadata.contentType,
    });
  },
  get: async (key: string) => {
    failIfReserved('get');
    const object = objects.get(key);
    if (isNil(object)) return null;
    return {
      body: new Response(object.body).body,
      httpMetadata: { contentType: object.contentType },
    };
  },
  list: async ({ prefix }: { prefix: string }) => {
    failIfReserved('list');
    return {
      objects: [...objects.keys()]
        .filter((key) => key.startsWith(prefix))
        .map((key) => ({ key })),
    };
  },
  // R2 と同じく、無いキーの削除も成功する。
  delete: async (keys: string | string[]) => {
    failIfReserved('delete');
    for (const key of [keys].flat()) objects.delete(key);
  },
};

/** 保存されているものを、キーの順に返す。 */
export const storedObjects = () =>
  [...objects]
    .map(([key, object]) => ({ key, ...object }))
    .sort((a, b) => a.key.localeCompare(b.key));

/** 次の操作を1回だけ失敗させる。skip を渡すと、その回数だけ成功させてから失敗させる。 */
export const failNextBucketOperation = (operation: Operation, skip = 0) => {
  failures.push({ operation, skip });
};

/** テストどうしが影響しないよう、中身と失敗の予約を消す。 */
export const resetIntegrationBucket = () => {
  objects.clear();
  failures.length = 0;
};
