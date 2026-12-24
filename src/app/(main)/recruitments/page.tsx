import {
  buildApiQueryString,
  buildPublicListUrl,
} from '../sessions/listQueries';
import { searchParamsCache } from '../sessions/searchParams';

import { InitialFetchPreload } from '@/components/elements/InitialFetchPreload';

import type { SearchParams } from 'nuqs/server';

export const metadata = { title: '募集' };

export default async function RecruitmentsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { publicSort, ...params } = await searchParamsCache.parse(searchParams);
  return (
    <InitialFetchPreload
      urls={[buildPublicListUrl(buildApiQueryString(params, publicSort), 0)]}
    />
  );
}
