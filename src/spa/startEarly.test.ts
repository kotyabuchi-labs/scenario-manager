// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';

import { toStartEarlyScript } from './startEarly';

const SCRIPT = toStartEarlyScript([
  {
    url: '/items/:id',
    files: ['/spa/detail.js', '/spa/detail.css'],
    requests: [
      { url: '/api/items/:id', hasFilter: false },
      { url: '/api/items/:id/search?limit=20', hasFilter: true },
    ],
  },
  { url: '/items/new', files: ['/spa/new.js'], requests: [] },
]);

/** HTML に書いたときと同じく、ページの URL を見て動かす。先に読み始めたものを返す */
const open = (path: string) => {
  window.history.replaceState(null, '', path);
  const script = document.createElement('script');
  script.textContent = SCRIPT;
  document.head.appendChild(script);
  // 読み方（as・crossorigin）が本物の読み込みと違うと、先に読んだものが使われず2回読むことになる
  return [...document.head.querySelectorAll('link')].map((link) =>
    ['rel', 'as', 'crossorigin', 'href']
      .filter((name) => link.hasAttribute(name))
      .map((name) => `${name}=${link.getAttribute(name)}`)
      .join(' '),
  );
};

describe('画面のプログラムと最初の API の先読み', () => {
  afterEach(() => {
    document.head.innerHTML = '';
  });

  it('開いた URL の画面のものだけを、URL の動的な段を当てはめて読み始める', () => {
    expect(open('/items/a%20b')).toEqual([
      'rel=modulepreload crossorigin= href=/spa/detail.js',
      'rel=preload as=style crossorigin= href=/spa/detail.css',
      'rel=preload as=fetch crossorigin=anonymous href=/api/items/a%20b',
      'rel=preload as=fetch crossorigin=anonymous href=/api/items/a%20b/search?limit=20',
    ]);
  });

  it('固定の URL は、同じ場所の動的な URL の画面と取り違えない', () => {
    expect(open('/items/new/')).toEqual([
      'rel=modulepreload crossorigin= href=/spa/new.js',
    ]);
  });

  it('絞り込みの付いた URL では、条件で変わる API だけを先に読まない', () => {
    expect(open('/items/a?q=b')).toEqual([
      'rel=modulepreload crossorigin= href=/spa/detail.js',
      'rel=preload as=style crossorigin= href=/spa/detail.css',
      'rel=preload as=fetch crossorigin=anonymous href=/api/items/a',
    ]);
  });

  it('一覧に無い URL では何もしない', () => {
    expect(open('/items/a/edit')).toEqual([]);
  });
});
