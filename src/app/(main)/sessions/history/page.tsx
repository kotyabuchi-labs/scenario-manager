import { preload } from 'react-dom';
import { isNil } from 'ramda';

import { getCurrentUserId } from '../adapter';
import {
  buildHistoryApiQueryString,
  buildHistoryListUrl,
  buildHistoryOverviewUrl,
} from '../listQueries';
import { searchParamsCache } from '../searchParams';

import type { SearchParams } from 'nuqs/server';
import type { RoleFilterValue, StatusFilterValue } from '../interface';

export const metadata = { title: '過去のセッション' };

export default async function SessionHistoryPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const userId = await getCurrentUserId();
  if (isNil(userId)) return null;

  const parsed = await searchParamsCache.parse(searchParams);
  const roles = parsed.roles.filter(
    (role): role is RoleFilterValue =>
      role === 'keeper' || role === 'player' || role === 'spectator',
  );
  const statuses = parsed.statuses.filter(
    (status): status is StatusFilterValue =>
      status === 'completed' || status === 'cancelled',
  );
  const query = buildHistoryApiQueryString(
    roles,
    statuses,
    parsed.historySystems,
    parsed.historySort,
  );
  preload(buildHistoryListUrl(query, 0), {
    as: 'fetch',
    crossOrigin: 'anonymous',
  });
  preload(buildHistoryOverviewUrl(), {
    as: 'fetch',
    crossOrigin: 'anonymous',
  });
  return null;
}
