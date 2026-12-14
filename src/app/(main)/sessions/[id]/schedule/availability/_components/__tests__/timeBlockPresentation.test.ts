import { describe, expect, it } from 'vitest';

import {
  calcSelectedTimeBlocksTotalMinutes,
  formatCandidateSum,
  formatCoverageLabel,
  formatMinutesLabel,
  formatTimeBlockDateTimeRange,
  getProgressStatus,
} from '../timeBlockPresentation';

describe('formatCoverageLabel', () => {
  it('観戦者がいない場合は必須参加者の人数を表示する', () => {
    expect(
      formatCoverageLabel({
        totalRequiredUsers: 3,
        coveredRequiredUsers: 2,
        totalSpectators: 0,
        coveredSpectators: 0,
      }),
    ).toBe('必須参加者 2/3');
  });

  it('参加できる観戦者が0人でも観戦者の人数を表示する', () => {
    expect(
      formatCoverageLabel({
        totalRequiredUsers: 3,
        coveredRequiredUsers: 3,
        totalSpectators: 2,
        coveredSpectators: 0,
      }),
    ).toBe('必須参加者 3/3・観戦 0/2');
  });
});

describe('formatCandidateSum', () => {
  const block = {
    startAt: '2026-12-07T19:00:00+09:00',
    endAt: '2026-12-07T20:30:00+09:00',
  };

  it('単独候補の合計時間を表示する', () => {
    expect(formatCandidateSum({ timeBlocks: [block], totalMinutes: 90 })).toBe(
      '合計 1時間30分',
    );
  });

  it('セットの件数と合計時間を表示する', () => {
    const otherBlock = {
      startAt: '2026-12-09T19:00:00+09:00',
      endAt: '2026-12-09T21:00:00+09:00',
    };
    expect(
      formatCandidateSum({
        timeBlocks: [block, otherBlock],
        totalMinutes: 210,
      }),
    ).toBe('2件セット / 合計 3時間30分');
  });
});

describe('formatMinutesLabel', () => {
  it('分のみの場合は「N分」と表示する', () => {
    expect(formatMinutesLabel(30)).toBe('30分');
  });

  it('時間のみの場合は「N時間」と表示する', () => {
    expect(formatMinutesLabel(120)).toBe('2時間');
  });

  it('時間と分がある場合は「N時間M分」と表示する', () => {
    expect(formatMinutesLabel(90)).toBe('1時間30分');
  });

  it('0分の場合は「0分」と表示する', () => {
    expect(formatMinutesLabel(0)).toBe('0分');
  });

  it('負の値は0分として扱う', () => {
    expect(formatMinutesLabel(-10)).toBe('0分');
  });

  it('小数は切り捨てる', () => {
    expect(formatMinutesLabel(90.7)).toBe('1時間30分');
  });
});

describe('getProgressStatus', () => {
  it('最低プレイ時間がnullの場合はneutralを返す', () => {
    expect(getProgressStatus(120, null)).toBe('neutral');
  });

  it('合計が最低時間以上の場合はsuccessを返す', () => {
    expect(getProgressStatus(120, 120)).toBe('success');
    expect(getProgressStatus(150, 120)).toBe('success');
  });

  it('合計が最低時間未満の場合はwarningを返す', () => {
    expect(getProgressStatus(60, 120)).toBe('warning');
  });
});

describe('calcSelectedTimeBlocksTotalMinutes', () => {
  it('空配列の場合は0を返す', () => {
    expect(calcSelectedTimeBlocksTotalMinutes([])).toBe(0);
  });

  it('複数タイムブロックの合計分数を返す', () => {
    const timeBlocks = [
      {
        startAt: '2025-03-15T10:00:00+09:00',
        endAt: '2025-03-15T12:00:00+09:00',
      },
      {
        startAt: '2025-03-16T14:00:00+09:00',
        endAt: '2025-03-16T15:30:00+09:00',
      },
    ];
    expect(calcSelectedTimeBlocksTotalMinutes(timeBlocks)).toBe(210);
  });
});

describe('formatTimeBlockDateTimeRange', () => {
  it('同一日のタイムブロックは日本語の曜日と時間帯を分けて表示する', () => {
    // 2時間差のタイムブロック（どのタイムゾーンでも同一日になる）
    const result = formatTimeBlockDateTimeRange({
      startAt: '2025-03-15T10:00:00+09:00',
      endAt: '2025-03-15T12:00:00+09:00',
    });

    expect(result.dateLabel).toMatch(/\d{1,2}\/\d{1,2} \([日月火水木金土]\)/);
    expect(result.timeLabel).toMatch(/\d{2}:\d{2}〜\d{2}:\d{2}/);
    expect(result.secondary).toBe('2時間');
  });

  it('日跨ぎタイムブロックは開始・終了それぞれに日付を表示する', () => {
    // 24時間差のタイムブロック（どのタイムゾーンでも日跨ぎになる）
    const result = formatTimeBlockDateTimeRange({
      startAt: '2025-03-15T00:00:00.000Z',
      endAt: '2025-03-16T00:00:00.000Z',
    });

    // 開始と終了それぞれに「日付 (曜日) 時刻」が含まれる
    expect(result.primary).toMatch(
      /\d{1,2}\/\d{1,2} \([日月火水木金土]\) \d{2}:\d{2}〜\d{1,2}\/\d{1,2} \([日月火水木金土]\) \d{2}:\d{2}/,
    );
  });

  it('日跨ぎタイムブロックのsecondaryに「日跨ぎ」ラベルが含まれる', () => {
    const result = formatTimeBlockDateTimeRange({
      startAt: '2025-03-15T00:00:00.000Z',
      endAt: '2025-03-16T00:00:00.000Z',
    });

    expect(result.secondary).toContain('日跨ぎ');
    expect(result.secondary).toMatch(/日跨ぎ \/ \d+時間/);
  });
});
