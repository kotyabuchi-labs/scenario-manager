import { sortBy } from 'ramda';

/** 最初に呼ぶ API。hasFilter は、絞り込みの条件によって URL が変わるもの */
type FirstRequest = { url: string; hasFilter: boolean };
/** 画面を1つ開くのに要るもの。url の動的な段は `:id` の形で書く */
type EarlyScreen = { url: string; files: string[]; requests: FirstRequest[] };

/** HTML に埋め込んで動かす。ほかの関数や import を使わない（この関数の中身だけを書き込むため）。 */
const startEarly = (screens: [string, string[], FirstRequest[]][]) => {
  for (const [pattern, files, requests] of screens) {
    const values = new RegExp(pattern).exec(location.pathname)?.groups;
    if (!values) continue;
    const add = (href: string, attributes: Record<string, string>) => {
      const link = document.createElement('link');
      for (const [name, value] of Object.entries(attributes))
        link.setAttribute(name, value);
      link.href = href;
      document.head.appendChild(link);
    };
    for (const file of files)
      add(
        file,
        file.endsWith('.css')
          ? { rel: 'preload', as: 'style', crossorigin: '' }
          : { rel: 'modulepreload', crossorigin: '' },
      );
    // 条件の付いた URL では、画面のプログラムが条件を読んでから取得する
    for (const { url, hasFilter } of requests)
      if (!hasFilter || !location.search)
        add(
          url.replace(/:(\w+)/g, (_, name: string) => values[name] ?? ''),
          { rel: 'preload', as: 'fetch', crossorigin: 'anonymous' },
        );
    return;
  }
};

/**
 * 開いた URL の画面のプログラムと、最初の API を、共通のプログラムを待たずに読み始めるスクリプト。
 * 待ってから順に読むと、URL を直接開いたときに、往復の回数だけ表示が遅れる。
 */
export const toStartEarlyScript = (screens: EarlyScreen[]) => {
  // 固定の URL を、同じ場所の動的な URL より先に当てる
  const rows = sortBy(({ url }) => url.replaceAll(':', '\uffff'), screens).map(
    ({ url, files, requests }) => [
      // groups は名前付きの段が無いと undefined になるので、空の段を1つ付ける
      `^${url.replace(/:(\w+)/g, '(?<$1>[^/]+)')}/?(?<end>)$`,
      files,
      requests,
    ],
  );
  return `(${startEarly.toString()})(${JSON.stringify(rows).replaceAll('<', '\\u003c')})`;
};

export type { EarlyScreen, FirstRequest };
