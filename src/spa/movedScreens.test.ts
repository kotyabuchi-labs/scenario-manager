import { describe, expect, it } from 'vitest';

import { createScreens, isMovedScreen } from './movedScreens';

describe('移した画面かの判定', () => {
  it('動的な URL に当たっても、まだ移していない固定の URL を優先する', () => {
    const screens = createScreens([
      { path: '/sessions/:id', isMoved: true },
      { path: '/sessions/new', isMoved: false },
    ]);
    expect(isMovedScreen('/sessions/01ABC', screens)).toBe(true);
    expect(isMovedScreen('/sessions/new', screens)).toBe(false);
    expect(isMovedScreen('/sessions/01ABC/applications', screens)).toBe(false);
  });
});
