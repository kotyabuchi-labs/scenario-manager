import { describe, expect, it } from 'vitest';

import {
  isSearchQueryTooLong,
  MAX_SEARCH_QUERY_LENGTH,
} from '../searchQueryLength';

describe('isSearchQueryTooLong', () => {
  it('エンコード後のクエリが上限ちょうどなら通す', () => {
    const query = `q=${'a'.repeat(MAX_SEARCH_QUERY_LENGTH - 2)}`;
    expect(isSearchQueryTooLong(query)).toBe(false);
  });

  it('エンコード後のクエリが上限を1文字超えると弾く', () => {
    const query = `q=${'a'.repeat(MAX_SEARCH_QUERY_LENGTH - 1)}`;
    expect(isSearchQueryTooLong(query)).toBe(true);
  });

  it('日本語はエンコード後の文字数で判定する', () => {
    const keyword = 'あ'.repeat(900);
    const query = new URLSearchParams({ q: keyword }).toString();
    expect(keyword.length).toBeLessThan(MAX_SEARCH_QUERY_LENGTH);
    expect(query).toBe(`q=${'%E3%81%82'.repeat(keyword.length)}`);
    expect(isSearchQueryTooLong(query)).toBe(true);
  });
});
