import { buildScenarioSearchUrl } from '../listQuery';
import { searchParamsCache } from '../searchParams';

import { InitialFetchPreload } from '@/components/elements/InitialFetchPreload';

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
  return (
    <InitialFetchPreload urls={[buildScenarioSearchUrl(filter, sort, 0)]} />
  );
}
