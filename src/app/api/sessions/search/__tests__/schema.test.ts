import { describe, expect, it } from 'vitest';

import { publicSessionSearchSchema } from '../schema';

describe('publicSessionSearchSchema', () => {
  it('省略された条件に公開卓の既定値を設定する', () => {
    const result = publicSessionSearchSchema.parse({});

    expect(result).toMatchObject({
      phases: ['RECRUITING', 'PREPARATION'],
      following: false,
      sort: 'date_asc',
      limit: 20,
      offset: 0,
    });
  });

  it('複数条件とページングを解析する', () => {
    const result = publicSessionSearchSchema.parse({
      systems: 'system-a,system-b',
      phases: 'RECRUITING,PREPARATION',
      sort: 'created_desc',
      limit: '10',
      offset: '20',
    });

    expect(result.systems).toEqual(['system-a', 'system-b']);
    expect(result.phases).toEqual(['RECRUITING', 'PREPARATION']);
    expect(result.limit).toBe(10);
    expect(result.offset).toBe(20);
  });

  it('明示された空の状態指定を保持する', () => {
    expect(publicSessionSearchSchema.parse({ phases: '' }).phases).toEqual([]);
  });

  it.each([
    { dateFrom: '2026-02-30' },
    { dateFrom: '2026-10-02', dateTo: '2026-10-01' },
    { phases: 'UNKNOWN' },
    { phases: 'RECRUITING,IN_PROGRESS' },
    { phases: 'COMPLETED' },
    { phases: 'CANCELLED' },
    { following: 'maybe' },
    { sort: 'invalid' },
    { limit: '0' },
    { offset: '-1' },
    { q: 'あ'.repeat(201) },
  ])('不正な条件を拒否する: %j', (input) => {
    expect(publicSessionSearchSchema.safeParse(input).success).toBe(false);
  });
});
