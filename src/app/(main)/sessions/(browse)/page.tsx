import { preload } from 'react-dom';

import { buildUpcomingListUrl } from '../listQueries';
import { searchParamsCache } from '../searchParams';

import { getCurrentUserId } from '@/lib/currentUser';

import type { SearchParams } from 'nuqs/server';
import type { UpcomingListGroup } from '../upcomingGroups';

export const metadata = { title: 'セッション' };

export default async function SessionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // 先読みは一覧を早く出すためだけのもの。確認できないことの表示は一覧に任せる
  const viewer = await getCurrentUserId();
  if (!viewer.success) return null;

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
