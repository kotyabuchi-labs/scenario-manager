import { describe, expect, it } from 'vitest';

import { upcomingQuerySchema } from '../schema';

describe('upcomingQuerySchema', () => {
  it('既定で一覧の取得条件を使う', () => {
    expect(upcomingQuerySchema.parse({})).toEqual({
      mode: 'list',
      sort: 'date_asc',
      group: 'all',
      limit: 20,
      offset: 0,
    });
  });

  it('mode=next を受け付ける', () => {
    expect(upcomingQuerySchema.parse({ mode: 'next' }).mode).toBe('next');
  });

  it.each([
    'adjusting',
    'recruiting',
  ])('一覧グループ %s を受け付ける', (group) => {
    expect(upcomingQuerySchema.parse({ group }).group).toBe(group);
  });

  it.each([
    { mode: 'unknown' },
    { sort: 'unknown' },
    { group: 'unknown' },
    { limit: '0' },
  ])('不正な取得条件 %j を拒否する', (query) => {
    expect(upcomingQuerySchema.safeParse(query).success).toBe(false);
  });
});
