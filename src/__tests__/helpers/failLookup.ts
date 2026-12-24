import { vi } from 'vitest';

/** 指定したパスへの問い合わせだけを、サーバーの障害にする。戻すのは呼び出し側（vi.unstubAllGlobals）。 */
export const failLookup = (path: string) => {
  const send = globalThis.fetch;
  vi.stubGlobal('fetch', (async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    return url.pathname === path
      ? Response.json({ message: `${path}の障害` }, { status: 500 })
      : send(input, init);
  }) satisfies typeof fetch);
};
