import type { ParsedScenario } from '@/lib/scenario-fetcher/types';

export const importSites = {
  booth: {
    name: 'BOOTH',
    mark: 'B',
    description: 'booth.pm の商品ページ',
  },
  talto: {
    name: 'TALTO',
    mark: 'T',
    description: 'talto.cc のシナリオページ',
  },
} satisfies Record<
  ParsedScenario['sourceType'],
  { name: string; mark: string; description: string }
>;
