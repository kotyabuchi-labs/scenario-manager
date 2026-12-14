import { describe, expect, it } from 'vitest';

import { getDistributionSource } from '../distribution';

describe('getDistributionSource', () => {
  it.each([
    ['https://booth.pm/ja/items/123', 'BOOTH'],
    ['https://umibe.booth.pm/items/123', 'BOOTH'],
    ['https://talto.cc/projects/umibe', 'TALTO'],
    ['http://example.com/scenarios/umibe', '外部サイト'],
    ['https://booth.pm.example.com/items/123', '外部サイト'],
    ['https://notbooth.pm/items/123', '外部サイト'],
    ['https://example.com/booth.pm', '外部サイト'],
    ['https://shop.talto.cc/projects/umibe', '外部サイト'],
  ])('%s の配布元は %s', (url, label) => {
    expect(getDistributionSource(url)).toEqual({ label, url });
  });

  it.each([
    null,
    '',
    'not-a-url',
    '/scenarios/umibe',
    'javascript:alert(1)',
    'ftp://example.com/scenarios/umibe',
  ])('%s から配布元を返さない', (url) => {
    expect(getDistributionSource(url)).toBeNull();
  });
});
