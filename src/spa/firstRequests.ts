import type { ScreenInput } from '@/types/screenInput';
import type { LayoutModule, PageModule } from './screens';
import type { FirstRequest } from './startEarly';

const modules = {
  ...import.meta.glob<PageModule>('../app/**/page.spa.tsx', { eager: true }),
  ...import.meta.glob<LayoutModule>('../app/**/layout.spa.tsx', {
    eager: true,
  }),
};
/** `[id]` の画面に渡す仮の値。あとで `:id` に戻す */
const toPlaceholder = (name: string) => `param_${name}_`;
const PLACEHOLDER = /param_(\w+?)_/g;

/** 読み取りを動かし、呼んだ API の URL を集める。 */
const collect = async (run: () => Promise<unknown>) => {
  const urls: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (input) => {
    urls.push(String(input));
    // 応答は要らない。呼んだ URL だけを集める
    throw new Error('ビルドでは API を呼ばない');
  };
  await run().catch(() => undefined);
  globalThis.fetch = original;
  return urls;
};

const readFirstRequests = async () => {
  const requests: Record<string, FirstRequest[]> = {};
  for (const [file, { queries, initialUrls }] of Object.entries(modules)) {
    const params = Object.fromEntries(
      [...file.matchAll(/\[(\w+)\]/g)].map(([, name = '']) => [
        name,
        toPlaceholder(name),
      ]),
    );
    /** 1つの書き出しを動かす。条件を読んだかどうかで、条件の付いた URL でも使えるかが分かる */
    const run = async (
      read: (input: ScreenInput) => readonly string[] | Promise<string[]>,
    ) => {
      let hasFilter = false;
      const urls = await read({
        params,
        get searchParams() {
          hasFilter = true;
          return new URLSearchParams();
        },
      });
      return urls.map((url) => ({
        url: url.replace(PLACEHOLDER, ':$1'),
        hasFilter,
      }));
    };
    requests[file.replace('../app/', '')] = [
      ...(await run((input) => initialUrls?.(input) ?? [])),
      ...(await run(async (input) => {
        const urls: string[] = [];
        for (const { queryKey, queryFn } of queries?.(input) ?? []) {
          const called = await collect(queryFn);
          if (called.length === 0)
            throw new Error(
              `${file} の ${queryKey.join('/')} が、どの API を呼ぶか調べられませんでした。queryFn の中で、最初に api.….$get(…) を呼んでください。`,
            );
          urls.push(...called);
        }
        return urls;
      })),
    ];
  }
  return requests;
};

/**
 * 画面のファイル（src/app から見たパス）ごとに、条件の無い URL で開いたときに最初に呼ぶ API を調べる。
 * 画面が並べた queries と initialUrls を、ビルドのときにそのまま動かして集めるので、画面ごとに書き足すものは無い。
 * vite.config.ts が使う。読み込み終わると動かせなくなるので、読み込みの中で集め終える。
 */
export const firstRequests = await readFirstRequests();
