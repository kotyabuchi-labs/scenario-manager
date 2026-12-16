import { preload } from 'react-dom';
import { isNil } from 'ramda';

import { getCurrentUserId } from '../adapter';
import { buildUpcomingListUrl } from '../listQueries';
import { searchParamsCache } from '../searchParams';

import type { SearchParams } from 'nuqs/server';
import type { UpcomingListGroup } from '../upcomingGroups';

export const metadata = { title: 'セッション' };

export default async function SessionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const userId = await getCurrentUserId();
  if (isNil(userId)) return null;

  const { upcomingSort, group } = await searchParamsCache.parse(searchParams);
  const groups: UpcomingListGroup[] = ['scheduled', 'unscheduled'];
  if (group === 'adjusting' || group === 'recruiting') groups.push(group);
  for (const listGroup of groups) {
    preload(buildUpcomingListUrl(upcomingSort, listGroup, 0), {
      as: 'fetch',
      crossOrigin: 'anonymous',
    });
  }
  return null;
}
