import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PUBLIC_PHASES,
  publicSearchParamsParsers,
  serializePublicSearchParams,
  toPublicSearchParams,
  upcomingSearchParamsParsers,
} from '../searchParams';

describe('出したスケジュールの URL パラメータ', () => {
  const availability = upcomingSearchParamsParsers.availability;

  it.each([
    [undefined, false],
    ['true', true],
    ['false', false],
  ] as const)('availability=%s を %s として扱う', (value, expected) => {
    expect(availability.parseServerSide(value)).toBe(expected);
  });
});

describe('募集一覧の状態 URL パラメータ', () => {
  const phases = publicSearchParamsParsers.phases;

  it('募集一覧で扱わない状態を捨て、扱う状態だけを返す', () => {
    expect(
      phases.parseServerSide('IN_PROGRESS,RECRUITING,COMPLETED,CANCELLED'),
    ).toEqual(['RECRUITING']);
  });

  it('省略時と、募集一覧で扱わない状態しかない場合は既定の2状態に戻る', () => {
    expect(phases.parseServerSide(undefined)).toEqual(DEFAULT_PUBLIC_PHASES);
    expect(phases.parseServerSide('IN_PROGRESS,COMPLETED')).toEqual(
      DEFAULT_PUBLIC_PHASES,
    );
  });

  it('両方の状態を外した結果を空の値として URL に保持する', () => {
    const query = serializePublicSearchParams({ phases: [] });
    const value = new URLSearchParams(query).get('phases');

    expect(query).toBe('?phases=');
    expect(phases.parseServerSide(value ?? undefined)).toEqual([]);
  });
});

/**
 * セッション一覧ページのURL検索パラメータ変換テスト
 *
 * 対応テストケース:
 * - T-SP-001: 状態が空なら空の状態指定を DB 条件に保持する
 * - T-SP-002: 全パラメータ指定で正しく変換される
 * - T-SP-003: systems指定時にsystemIdsが設定される
 * - T-SP-004: 日付文字列がDateオブジェクトに変換される
 * - T-SP-005: 空文字qではscenarioNameが設定されない
 */
describe('toPublicSearchParams', () => {
  // T-SP-001: 状態が空なら空の状態指定を DB 条件に保持する
  it('状態が空なら空の状態指定を DB 条件に保持する', () => {
    const result = toPublicSearchParams({
      systems: [],
      phases: [],
      dateFrom: null,
      dateTo: null,
      q: '',
    });

    expect(result).toEqual({ phases: [] });
  });

  // T-SP-002: 全パラメータ指定で正しく変換される
  it('全パラメータ指定で正しく変換される', () => {
    const result = toPublicSearchParams({
      systems: ['system-1', 'system-2'],
      phases: ['RECRUITING', 'PREPARATION'],
      dateFrom: '2026-01-01',
      dateTo: '2026-12-31',
      q: 'クトゥルフ',
    });

    expect(result.systemIds).toEqual(['system-1', 'system-2']);
    expect(result.phases).toEqual(['RECRUITING', 'PREPARATION']);
    expect(result.dateFrom).toBeInstanceOf(Date);
    expect(result.dateTo).toBeInstanceOf(Date);
    expect(result.scenarioName).toBe('クトゥルフ');
  });

  // T-SP-003: systems指定時にsystemIdsが設定される
  it('systems指定時にsystemIdsが設定される', () => {
    const result = toPublicSearchParams({
      systems: ['system-1'],
      phases: [],
      dateFrom: null,
      dateTo: null,
      q: '',
    });

    expect(result.systemIds).toEqual(['system-1']);
    expect(result.phases).toEqual([]);
    expect(result.dateFrom).toBeUndefined();
    expect(result.dateTo).toBeUndefined();
    expect(result.scenarioName).toBeUndefined();
  });

  // T-SP-004: 日付文字列がDateオブジェクトに変換される
  it('日付文字列がDateオブジェクトに変換される', () => {
    const result = toPublicSearchParams({
      systems: [],
      phases: [],
      dateFrom: '2026-06-15',
      dateTo: '2026-06-30',
      q: '',
    });

    expect(result.dateFrom).toBeInstanceOf(Date);
    expect(result.dateTo).toBeInstanceOf(Date);
    expect(result.dateFrom?.toISOString()).toContain('2026-06-15');
    expect(result.dateTo?.toISOString()).toContain('2026-06-30');
  });

  // T-SP-005: 空文字qではscenarioNameが設定されない
  it('空文字qではscenarioNameが設定されない', () => {
    const result = toPublicSearchParams({
      systems: [],
      phases: [],
      dateFrom: null,
      dateTo: null,
      q: '',
    });

    expect(result.scenarioName).toBeUndefined();
  });

  // phases指定時にphasesが設定される
  it('phases指定時にphasesが設定される', () => {
    const result = toPublicSearchParams({
      systems: [],
      phases: ['RECRUITING'],
      dateFrom: null,
      dateTo: null,
      q: '',
    });

    expect(result.phases).toEqual(['RECRUITING']);
  });
});

it('不正な日付をDB条件へ渡さない', () => {
  const result = toPublicSearchParams({
    systems: [],
    phases: ['RECRUITING'],
    dateFrom: '2026-02-30',
    dateTo: 'invalid',
    q: '',
  });
  expect(result.phases).toEqual(['RECRUITING']);
  expect(result.dateFrom).toBeUndefined();
  expect(result.dateTo).toBeUndefined();
});
