import { render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InitialFetchPreload } from './InitialFetchPreload';

const URLS = ['/api/lists?group=a', '/api/lists?group=b'];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InitialFetchPreload', () => {
  it('サーバーで描画した HTML に、渡した URL の先読みを入れる', () => {
    vi.stubGlobal('window', undefined);

    const html = renderToString(<InitialFetchPreload urls={URLS} />);

    const links = html.match(/<link [^>]*>/g) ?? [];
    expect(links).toHaveLength(2);
    expect(links[0]).toContain('rel="preload"');
    expect(links[0]).toContain('as="fetch"');
    expect(links[0]).toContain('href="/api/lists?group=a"');
    expect(links[1]).toContain('href="/api/lists?group=b"');
  });

  it('画面の中の移動でブラウザが描画したときは、先読みしない', () => {
    render(<InitialFetchPreload urls={URLS} />);

    expect(document.querySelectorAll('link[rel="preload"]')).toHaveLength(0);
  });
});
