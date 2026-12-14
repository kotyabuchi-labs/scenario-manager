import { describe, expect, it, vi } from 'vitest';

import { formatPlaytime, formatRelativeTime } from '../formatters';

describe('formatPlaytime', () => {
  it('min/max両方は「5〜6時間」（単位は末尾のみ）', () => {
    expect(formatPlaytime(300, 360)).toBe('5〜6時間');
  });

  it('min===maxは「5時間」', () => {
    expect(formatPlaytime(300, 300)).toBe('5時間');
  });

  it('端数は時間単位に切り上げる', () => {
    expect(formatPlaytime(150, 330)).toBe('3〜6時間'); // 2.5h→3, 5.5h→6
  });

  it('minのみは「3時間〜」', () => {
    expect(formatPlaytime(180, null)).toBe('3時間〜');
  });

  it('maxのみは「〜7時間」', () => {
    expect(formatPlaytime(null, 420)).toBe('〜7時間');
  });

  it('どちらもなしは「-」', () => {
    expect(formatPlaytime(null, null)).toBe('-');
  });
});

describe('formatRelativeTime', () => {
  it('1分未満は「たった今」', () => {
    const now = new Date('2026-02-12T12:00:00Z');
    vi.setSystemTime(now);
    expect(formatRelativeTime('2026-02-12T11:59:30Z')).toBe('たった今');
    vi.useRealTimers();
  });

  it('1分〜59分は「N分前」', () => {
    const now = new Date('2026-02-12T12:00:00Z');
    vi.setSystemTime(now);
    expect(formatRelativeTime('2026-02-12T11:55:00Z')).toBe('5分前');
    expect(formatRelativeTime('2026-02-12T11:01:00Z')).toBe('59分前');
    vi.useRealTimers();
  });

  it('1時間〜23時間は「N時間前」', () => {
    const now = new Date('2026-02-12T12:00:00Z');
    vi.setSystemTime(now);
    expect(formatRelativeTime('2026-02-12T11:00:00Z')).toBe('1時間前');
    expect(formatRelativeTime('2026-02-11T13:00:00Z')).toBe('23時間前');
    vi.useRealTimers();
  });

  it('1日前は「昨日」', () => {
    const now = new Date('2026-02-12T12:00:00Z');
    vi.setSystemTime(now);
    expect(formatRelativeTime('2026-02-11T12:00:00Z')).toBe('昨日');
    vi.useRealTimers();
  });

  it('2日〜6日は「N日前」', () => {
    const now = new Date('2026-02-12T12:00:00Z');
    vi.setSystemTime(now);
    expect(formatRelativeTime('2026-02-10T12:00:00Z')).toBe('2日前');
    expect(formatRelativeTime('2026-02-06T12:00:00Z')).toBe('6日前');
    vi.useRealTimers();
  });

  it('7日〜29日は「N週間前」', () => {
    const now = new Date('2026-02-12T12:00:00Z');
    vi.setSystemTime(now);
    expect(formatRelativeTime('2026-02-05T12:00:00Z')).toBe('1週間前');
    expect(formatRelativeTime('2026-01-22T12:00:00Z')).toBe('3週間前');
    vi.useRealTimers();
  });

  it('30日以上は「Nヶ月前」', () => {
    const now = new Date('2026-02-12T12:00:00Z');
    vi.setSystemTime(now);
    expect(formatRelativeTime('2026-01-10T12:00:00Z')).toBe('1ヶ月前');
    expect(formatRelativeTime('2025-09-12T12:00:00Z')).toBe('5ヶ月前');
    vi.useRealTimers();
  });

  it('未来の日付は「たった今」', () => {
    const now = new Date('2026-02-12T12:00:00Z');
    vi.setSystemTime(now);
    expect(formatRelativeTime('2026-02-13T12:00:00Z')).toBe('たった今');
    vi.useRealTimers();
  });

  it('12ヶ月以上はJSTの日付表示', () => {
    const now = new Date('2026-02-12T12:00:00Z');
    vi.setSystemTime(now);
    const result = formatRelativeTime('2024-12-01T15:30:00Z');
    expect(result).toBe('2024/12/2');
    vi.useRealTimers();
  });
});
