import { expect, vi } from 'vitest';

/** 操作の間だけ、path を含む通信を障害にする。障害に当たらなければ、確かめたことにしない。 */
export const withOutage = async <T>(
  path: string,
  operation: () => Promise<T>,
) => {
  const { fetch } = globalThis;
  let outages = 0;
  const spy = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation((input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.includes(path)) return fetch(input, init);
      outages += 1;
      return Promise.resolve(
        Response.json({ message: 'down' }, { status: 500 }),
      );
    });
  try {
    const result = await operation();
    expect(outages).toBeGreaterThan(0);
    return result;
  } finally {
    spy.mockRestore();
  }
};
