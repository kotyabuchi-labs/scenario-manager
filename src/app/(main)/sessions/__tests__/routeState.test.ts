import { describe, expect, it } from 'vitest';

import {
  buildSessionListHref,
  getSessionListPath,
  resolveLegacySessionUrl,
  resolveSessionDetailReturnTo,
  sessionSubpageHref,
  toListQuery,
} from '../routeState';

const id = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

describe('旧タブURL', () => {
  it('各タブの条件だけを移行する', () => {
    expect(
      resolveLegacySessionUrl(
        new URLSearchParams('tab=public&q=test&roles=player'),
      ),
    ).toBe('/recruitments?q=test');
    expect(
      resolveLegacySessionUrl(
        new URLSearchParams('tab=upcoming&view=calendar&historySort=date_asc'),
      ),
    ).toBe('/sessions?view=calendar');
    expect(
      resolveLegacySessionUrl(new URLSearchParams('tab=history&roles=player')),
    ).toBe('/sessions/history?roles=player');
    expect(resolveLegacySessionUrl(new URLSearchParams('q=test'))).toBeNull();
    expect(
      resolveLegacySessionUrl(new URLSearchParams('tab=invalid')),
    ).toBeNull();
  });
});

describe('一覧のURL', () => {
  it.each([
    [
      '/sessions',
      'upcomingSort=date_desc&view=calendar&month=2026-11&day=2026-11-28&group=adjusting',
    ],
    [
      '/recruitments',
      'systems=sys1&systems=sys2&phases=recruiting&dateFrom=2026-11-01&dateTo=2026-11-30&q=A%26B&publicSort=date_asc',
    ],
    [
      '/sessions/history',
      'roles=player&statuses=completed&historySystems=sys1&historySort=date_asc',
    ],
  ] as const)('%s に対応する条件だけを残す', (path, query) => {
    const search = new URLSearchParams(`?${query}&offset=20`);
    expect(toListQuery(path, search)).toBe(`?${query}`);
    expect(buildSessionListHref(path, search)).toBe(`${path}?${query}`);
  });

  it('対応する条件がなければクエリを付けない', () => {
    expect(toListQuery('/sessions', '?q=test')).toBe('');
    expect(buildSessionListHref('/sessions/history', '')).toBe(
      '/sessions/history',
    );
  });

  it.each([
    '/sessions',
    '/recruitments',
    '/sessions/history',
  ])('%s の一覧と詳細から一覧のパスを求める', (path) => {
    expect(getSessionListPath(path)).toBe(path);
    expect(getSessionListPath(`${path}/${id}`)).toBe(path);
  });

  it('一覧と詳細以外のパスを判別対象にしない', () => {
    expect(getSessionListPath('/sessions/new')).toBeUndefined();
    expect(getSessionListPath(`/sessions/${id}/applications`)).toBeUndefined();
    expect(getSessionListPath(`/scenarios/${id}`)).toBeUndefined();
  });
});

describe('操作サブページの復帰先', () => {
  it.each([
    'true',
    'false',
  ])('詳細へのリンクと操作サブページからの復帰先に availability=%s を残す', (availability) => {
    const pathname = `/sessions/${id}`;
    const query = `view=calendar&month=2026-11&availability=${availability}`;
    const listQuery = toListQuery('/sessions', `?${query}&offset=20`);
    const detailHref = `${pathname}${listQuery}`;
    expect(detailHref).toBe(`${pathname}?${query}`);

    const href = sessionSubpageHref(
      'applications',
      id,
      pathname,
      new URLSearchParams(listQuery),
    );
    const detailReturnTo = new URL(
      href,
      'https://example.test',
    ).searchParams.get('detailReturnTo');
    expect(detailReturnTo).toBe(detailHref);
    expect(resolveSessionDetailReturnTo(detailReturnTo ?? undefined, id)).toBe(
      detailHref,
    );
  });

  it.each([
    ['/sessions', 'upcomingSort=date_desc&view=calendar&group=recruiting'],
    ['/recruitments', 'q=A%26B&publicSort=date_asc'],
    ['/sessions/history', 'roles=player&historySort=date_asc'],
  ])('%s の詳細と元一覧の条件を維持する', (path, query) => {
    const pathname = `${path}/${id}`;
    const detailHref = `${pathname}?${query}`;
    const href = sessionSubpageHref(
      'applications',
      id,
      pathname,
      new URLSearchParams(query),
    );
    const detailReturnTo = new URL(
      href,
      'https://example.test',
    ).searchParams.get('detailReturnTo');
    expect(detailReturnTo).toBe(detailHref);
    expect(resolveSessionDetailReturnTo(detailReturnTo ?? undefined, id)).toBe(
      detailHref,
    );
  });

  it.each([
    `//evil.test/sessions/${id}`,
    `https://evil.test/sessions/${id}`,
    `/recruitments\\${id}`,
    `/recruitments/${id}#`,
    `/recruitments/${id}#x`,
    `/recruitments/${id}?view=calendar`,
    `/sessions/history/${id}?unknown=value`,
    `/sessions/${id}?roles=player`,
    `/recruitments/${id}?${new URLSearchParams({ returnTo: '/recruitments' })}`,
    `/recruitments/${id}/applications`,
    '/recruitments/01ARZ3NDEKTSV4RRFFQ69G5FAW',
    '/sessions/history',
  ])('許可されない復帰先 %s を拒否する', (value) => {
    expect(resolveSessionDetailReturnTo(value, id)).toBe(`/sessions/${id}`);
  });

  it('セッションIDが不正なら一覧を返す', () => {
    expect(resolveSessionDetailReturnTo('/sessions/new', 'new')).toBe(
      '/sessions',
    );
  });
});
