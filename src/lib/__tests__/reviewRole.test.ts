import { describe, expect, it } from 'vitest';

import { getReviewRole } from '../reviewRole';

describe('getReviewRole', () => {
  it('関連するセッションがないレビューには役割を付けない', () => {
    expect(getReviewRole('author', null)).toBeNull();
  });

  it('投稿者がセッションの主催者ならGMを返す', () => {
    expect(getReviewRole('author', { keeper_id: 'author' })).toBe('GM');
  });

  it.each([
    'another-user',
    null,
  ])('主催者が %s のセッションではPLを返す', (keeperId) => {
    expect(getReviewRole('author', { keeper_id: keeperId })).toBe('PL');
  });
});
