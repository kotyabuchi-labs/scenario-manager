import { preload } from 'react-dom';

import { buildScenarioSearchUrl } from '../listQuery';
import { searchParamsCache } from '../searchParams';

import type { SearchParams as NuqsSearchParams } from 'nuqs/server';

export const metadata = {
  title: 'シナリオ検索',
  description: 'TRPGシナリオを検索',
};

type PageProps = {
  searchParams: Promise<NuqsSearchParams>;
};

export default async function ScenariosPage({ searchParams }: PageProps) {
  const { sort, ...filter } = await searchParamsCache.parse(searchParams);
  preload(buildScenarioSearchUrl(filter, sort, 0), {
    as: 'fetch',
    crossOrigin: 'anonymous',
  });
  return null;
}
