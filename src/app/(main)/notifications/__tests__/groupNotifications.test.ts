import { describe, expect, it } from 'vitest';

import {
  groupedNotifications,
  makeApprovedNotification,
  notificationNow,
} from '../__mocks__/notificationMocks';
import { groupNotifications } from '../groupNotifications';

const idsOf = (groups: ReturnType<typeof groupNotifications>) =>
  groups.map(({ label, items }) => [
    label,
    items.map(({ session }) => session?.session_name),
  ]);

describe('通知の日ごとのまとまり', () => {
  it('新しい順に並べ、今日・昨日・今週・それより前に分ける', () => {
    expect(
      idsOf(groupNotifications(groupedNotifications, notificationNow)),
    ).toEqual([
      ['今日', ['卓1', '卓2']],
      ['昨日', ['卓3']],
      ['今週', ['卓4']],
      ['それより前', ['卓5']],
    ]);
  });

  it('通知の無いまとまりは出さない', () => {
    const [todayOnly] = groupedNotifications.slice(1, 2);
    expect(
      idsOf(groupNotifications(todayOnly ? [todayOnly] : [], notificationNow)),
    ).toEqual([['今日', ['卓1']]]);
  });

  it('件数を渡すと、新しい順にその件数までをまとめる', () => {
    expect(
      idsOf(groupNotifications(groupedNotifications, notificationNow, 3)),
    ).toEqual([
      ['今日', ['卓1', '卓2']],
      ['昨日', ['卓3']],
    ]);
  });

  it('日本時間の日付で分ける（UTC ではまだ前の日でも、日本時間で今日なら今日）', () => {
    // 日本時間 2026-12-14 00:10（UTC では 12-13）
    const justAfterMidnight = makeApprovedNotification(
      9,
      '2026-12-13T15:10:00Z',
    );
    expect(
      idsOf(groupNotifications([justAfterMidnight], notificationNow)),
    ).toEqual([['今日', ['卓9']]]);
  });
});
