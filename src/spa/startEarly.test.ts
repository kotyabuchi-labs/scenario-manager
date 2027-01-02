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
  return [...document.head.querySelectorAll('link')].map(
    (link) => `${link.rel} ${link.getAttribute('href')}`,
  );
};

describe('画面のプログラムと最初の API の先読み', () => {
  afterEach(() => {
    document.head.innerHTML = '';
  });

  it('開いた URL の画面のものだけを、URL の動的な段を当てはめて読み始める', () => {
    expect(open('/items/a%20b')).toEqual([
      'modulepreload /spa/detail.js',
      'preload /spa/detail.css',
      'preload /api/items/a%20b',
      'preload /api/items/a%20b/search?limit=20',
    ]);
  });

  it('固定の URL は、同じ場所の動的な URL の画面と取り違えない', () => {
    expect(open('/items/new/')).toEqual(['modulepreload /spa/new.js']);
  });

  it('絞り込みの付いた URL では、条件で変わる API だけを先に読まない', () => {
    expect(open('/items/a?q=b')).toEqual([
      'modulepreload /spa/detail.js',
      'preload /spa/detail.css',
      'preload /api/items/a',
    ]);
  });

  it('一覧に無い URL では何もしない', () => {
    expect(open('/items/a/edit')).toEqual([]);
  });
});
