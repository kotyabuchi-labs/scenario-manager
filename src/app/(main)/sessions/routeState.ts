import { isNil } from 'ramda';

import type { Route } from 'next';

const PARAMS = {
  '/recruitments': [
    'systems',
    'phases',
    'dateFrom',
    'dateTo',
    'q',
    'publicSort',
  ],
  '/sessions': [
    'upcomingSort',
    'view',
    'month',
    'day',
    'availability',
    'group',
  ],
  '/sessions/history': ['roles', 'statuses', 'historySystems', 'historySort'],
} as const;

type SessionListPath = keyof typeof PARAMS;

const SESSION_ID = /^[0-9A-HJKMNP-TV-Z]{26}$/i;

const isSessionListPath = (pathname: string): pathname is SessionListPath =>
  Object.hasOwn(PARAMS, pathname);

/** 一覧または詳細の pathname に対応する一覧のパスを返す。 */
export const getSessionListPath = (
  pathname: string,
): SessionListPath | undefined => {
  if (isSessionListPath(pathname)) return pathname;

  const lastSlash = pathname.lastIndexOf('/');
  const listPath = pathname.slice(0, lastSlash);
  const id = pathname.slice(lastSlash + 1);
  return isSessionListPath(listPath) && SESSION_ID.test(id)
    ? listPath
    : undefined;
};

/** 一覧に対応する条件だけをクエリ文字列にする。 */
export const toListQuery = (
  listPath: SessionListPath,
  search: URLSearchParams | string,
): '' | `?${string}` => {
  const params =
    typeof search === 'string' ? new URLSearchParams(search) : search;
  const selected = new URLSearchParams();
  for (const key of PARAMS[listPath]) {
    for (const value of params.getAll(key)) selected.append(key, value);
  }
  return selected.size ? `?${selected}` : '';
};

/** 一覧のパスとその一覧の条件からリンク先を作る。 */
export const buildSessionListHref = (
  listPath: SessionListPath,
  search: URLSearchParams | string,
): Route => `${listPath}${toListQuery(listPath, search)}`;

/** 旧タブURLを用途別URLへ変換する。tabがない場合は変換しない。 */
export const resolveLegacySessionUrl = (
  params: URLSearchParams,
): Route | null => {
  const tab = params.get('tab');
  const path: SessionListPath | null =
    tab === 'public'
      ? '/recruitments'
      : tab === 'upcoming'
        ? '/sessions'
        : tab === 'history'
          ? '/sessions/history'
          : null;
  if (path === null) return null;
  const selected = new URLSearchParams();
  for (const key of PARAMS[path]) {
    for (const value of params.getAll(key)) selected.append(key, value);
  }
  const query = selected.toString();
  return (query ? `${path}?${query}` : path) as Route;
};

/** 操作サブページの復帰先を、同じセッションの詳細と対応する一覧の条件に絞る。 */
export const resolveSessionDetailReturnTo = (
  value: string | string[] | undefined,
  id: string,
): Route => {
  if (!SESSION_ID.test(id)) return '/sessions';
  const fallback = `/sessions/${id}` as Route;
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    value.includes('#')
  )
    return fallback;
  try {
    const url = new URL(value, 'https://session-return.invalid');
    const listPath = getSessionListPath(url.pathname);
    if (
      url.origin !== 'https://session-return.invalid' ||
      isNil(listPath) ||
      url.pathname !== `${listPath}/${id}`
    )
      return fallback;

    const allowed: readonly string[] = PARAMS[listPath];
    if ([...url.searchParams.keys()].some((key) => !allowed.includes(key)))
      return fallback;

    return `${url.pathname}${url.search}` as Route;
  } catch {
    return fallback;
  }
};

export const sessionSubpageHref = (
  subpage: string,
  id: string,
  pathname: string,
  search: URLSearchParams,
): Route => {
  const detail = resolveSessionDetailReturnTo(
    `${pathname}${search.size ? `?${search}` : ''}`,
    id,
  );
  return `/sessions/${id}/${subpage}?detailReturnTo=${encodeURIComponent(detail)}` as Route;
};
