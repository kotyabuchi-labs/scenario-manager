import { buildUpcomingListUrl } from '../listQueries';
import { searchParamsCache } from '../searchParams';

import { InitialFetchPreload } from '@/components/elements/InitialFetchPreload';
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
  return (
    <InitialFetchPreload
      urls={groups.map((listGroup) =>
        buildUpcomingListUrl(upcomingSort, listGroup, 0),
      )}
    />
  );
}
