import { preload } from 'react-dom';

import {
  buildApiQueryString,
  buildPublicListUrl,
} from '../sessions/listQueries';
import { searchParamsCache } from '../sessions/searchParams';

import type { SearchParams } from 'nuqs/server';

export const metadata = { title: '募集' };

export default async function RecruitmentsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { publicSort, ...params } = await searchParamsCache.parse(searchParams);
  preload(buildPublicListUrl(buildApiQueryString(params, publicSort), 0), {
    as: 'fetch',
    crossOrigin: 'anonymous',
  });
  return null;
}
