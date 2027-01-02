import { describe, expect, it, vi } from 'vitest';

import { firstRequests } from './firstRequests';

// 本物の呼び出し口で、どの URL を呼ぶかを集める
vi.unmock('@/lib/api/client');

describe('画面を開いて最初に呼ぶ API', () => {
  it('画面が並べた読み取りから、動的な段を名前に戻した URL を集める', () => {
    expect(firstRequests).toMatchObject({
      '(main)/layout.spa.tsx': [{ url: '/api/viewer', hasFilter: false }],
      '(main)/scenarios/(browse)/[id]/page.spa.tsx': [
        { url: '/api/scenarios/:id', hasFilter: false },
      ],
    });
  });

  it('絞り込みの条件で変わる URL に、印を付ける', () => {
    expect(firstRequests['(main)/scenarios/(browse)/page.spa.tsx']).toEqual([
      { url: expect.stringContaining('/search?'), hasFilter: true },
    ]);
  });
});
