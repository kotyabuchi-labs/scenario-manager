// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearFormDrafts,
  DRAFT_RETURN_TO_KEY,
  removeFormDraft,
  removeStaleFormDrafts,
  saveFormDraft,
  takeFormDraft,
} from '../formDraft';

const value = { title: '深海卓' };
const HOUR = 60 * 60 * 1000;
const take = (userId = 'viewer') => takeFormDraft('session', userId);

/** いまの時刻に、ページを読み込み直したことにする */
const openPage = () =>
  vi.spyOn(performance, 'timeOrigin', 'get').mockReturnValue(Date.now());

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-25T00:00:00Z') });
  // 特に断らなければ、残したあとにページを読み直したことにする
  vi.spyOn(performance, 'timeOrigin', 'get').mockReturnValue(
    Number.POSITIVE_INFINITY,
  );
  window.localStorage.clear();
  window.history.replaceState(null, '', '/sessions/new?scenarioId=1');
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('書きかけの入力の保存', () => {
  it('保存した本人が取り出せて、取り出すとブラウザーから消える', () => {
    expect(saveFormDraft('session', 'viewer', value)).toBe(true);
    expect(window.localStorage.getItem(DRAFT_RETURN_TO_KEY)).toBe(
      '/sessions/new?scenarioId=1',
    );
    expect(take()).toEqual(value);
    expect(take()).toBeUndefined();
    expect(window.localStorage).toHaveLength(0);
  });

  it('残したあとにページを読み直すまでは渡さず、ブラウザーに残しておく', () => {
    openPage();
    saveFormDraft('session', 'viewer', value);
    expect(take()).toBeUndefined();
    vi.advanceTimersByTime(HOUR);
    openPage();
    expect(take()).toEqual(value);
    expect(take()).toBeUndefined();
  });

  it('ほかの利用者とほかのフォームには渡さない', () => {
    saveFormDraft('session', 'viewer', value);
    expect(take('other')).toBeUndefined();
    expect(takeFormDraft('scenario', 'viewer')).toBeUndefined();
  });

  it(
    '24時間までは取り出せて、過ぎると取り出せない',
    { meta: { criteria: ['common.login-expired.expires'] } },
    () => {
      saveFormDraft('session', 'viewer', value);
      vi.advanceTimersByTime(24 * HOUR - 1);
      expect(take()).toEqual(value);

      saveFormDraft('session', 'viewer', value);
      vi.advanceTimersByTime(24 * HOUR);
      expect(take()).toBeUndefined();
    },
  );

  it('壊れた中身は使わない', () => {
    saveFormDraft('session', 'viewer', value);
    for (const key of Object.keys(window.localStorage))
      window.localStorage.setItem(key, '{');
    expect(take()).toBeUndefined();
  });

  it('期限が過ぎたものと、ログインしている人のものでないものだけを片付ける', () => {
    saveFormDraft('session', 'viewer', value);
    removeStaleFormDrafts('viewer');
    removeStaleFormDrafts(undefined);
    expect(take()).toEqual(value);

    saveFormDraft('session', 'viewer', value);
    removeStaleFormDrafts('other');
    expect(window.localStorage).toHaveLength(0);

    saveFormDraft('session', 'viewer', value);
    vi.advanceTimersByTime(24 * HOUR);
    removeStaleFormDrafts(undefined);
    expect(window.localStorage).toHaveLength(0);
  });

  it('フォームごとにも、全部まとめても消せて、ほかの保存は残す', () => {
    window.localStorage.setItem('tone', 'dark');
    saveFormDraft('session', 'viewer', value);
    saveFormDraft('scenario', 'viewer', value);
    removeFormDraft('session');
    expect(take()).toBeUndefined();
    expect(takeFormDraft('scenario', 'viewer')).toEqual(value);
    saveFormDraft('scenario', 'viewer', value);
    saveFormDraft('session', 'viewer', value);
    clearFormDrafts();
    expect(Object.keys(window.localStorage)).toEqual(['tone']);
  });

  it('消した入力の画面には戻さず、残った入力の画面へ戻す', () => {
    saveFormDraft('session', 'viewer', value);
    vi.advanceTimersByTime(HOUR);
    window.history.replaceState(null, '', '/scenarios/new');
    saveFormDraft('scenario', 'viewer', value);
    const returnTo = () => window.localStorage.getItem(DRAFT_RETURN_TO_KEY);
    expect(returnTo()).toBe('/scenarios/new');
    removeFormDraft('scenario');
    expect(returnTo()).toBe('/sessions/new?scenarioId=1');
    removeFormDraft('session');
    expect(returnTo()).toBeNull();
  });

  it('ブラウザーに保存できないときは、保存できなかったと返す', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(saveFormDraft('session', 'viewer', value)).toBe(false);
  });
});
