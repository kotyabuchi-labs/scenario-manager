import { describe, expect, it } from 'vitest';

import { historyQuerySchema, upcomingQuerySchema } from '../../schema';
import { calendarQuerySchema } from '../schema';

describe('一覧APIの条件', () => {
  it('月を検証する', () => {
    expect(
      calendarQuerySchema.safeParse({ year: '2026', month: '11' }).success,
    ).toBe(true);
    for (const month of ['0', '13', '1.5', ''])
      expect(
        calendarQuerySchema.safeParse({ year: '2026', month }).success,
      ).toBe(false);
  });
  it('ページとグループを制限する', () => {
    expect(
      upcomingQuerySchema.safeParse({
        group: 'scheduled',
        limit: '20',
        offset: '40',
      }).success,
    ).toBe(true);
    for (const value of [
      { group: 'invalid' },
      { limit: '101' },
      { offset: '-1' },
      { offset: '10001' },
    ])
      expect(upcomingQuerySchema.safeParse(value).success).toBe(false);
  });
  it('履歴条件の不正な役割と状態を拒否する', () => {
    expect(
      historyQuerySchema.safeParse({
        roles: 'keeper,player',
        statuses: 'completed',
      }).success,
    ).toBe(true);
    expect(historyQuerySchema.safeParse({ roles: 'unknown' }).success).toBe(
      false,
    );
    expect(historyQuerySchema.safeParse({ statuses: 'unknown' }).success).toBe(
      false,
    );
  });
});
