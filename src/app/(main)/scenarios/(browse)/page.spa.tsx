import { buildScenarioSearchUrl } from '../listQuery';
import { loadSearchParams } from '../searchParams';

import type { ScreenInput } from '@/types/screenInput';

export const Metadata = () => (
  <>
    <title>シナリオ検索</title>
    <meta name="description" content="TRPGシナリオを検索" />
  </>
);

export const initialUrls = ({ searchParams }: ScreenInput) => {
  const { sort, ...filter } = loadSearchParams(searchParams);
  return [buildScenarioSearchUrl(filter, sort, 0)];
};

/** 一覧は layout.spa.tsx が出す */
export default function ScenariosPage() {
  return null;
}
