import { waitForMockAction } from './actionDelay';

import type { ScenarioQuickSearchOptionProps } from '@/components/blocks/ScenarioQuickSearch/ScenarioQuickSearchOption';

type QuickSearchRow = ScenarioQuickSearchOptionProps['scenario'];

type MockQuickSearchOptions = {
  /** success は待ってから返す。failedOnce は最初の1回だけ失敗を返す */
  mode?: 'success' | 'failed' | 'failedOnce';
};

const buildRow = (
  index: number,
  name: string,
  system: QuickSearchRow['system'],
  scenarioImageUrl: string | null = null,
): QuickSearchRow => ({
  scenarioId: `01HQ41CKSEARCH00000000000${index}`,
  name,
  scenarioImageUrl,
  system,
});

const cthulhu = { name: 'クトゥルフ神話TRPG', color: 'oklch(0.674 0.103 245)' };

/** 「深海」で一致する12件のうち、新しい登録順に6件。 */
export const quickSearchRows: QuickSearchRow[] = [
  buildRow(1, '深海より還る声', cthulhu, '/storybook/scenario-umibe.jpg'),
  buildRow(2, '深海図書館の司書', {
    name: 'エモクロアTRPG',
    color: 'oklch(0.674 0.103 290)',
  }),
  buildRow(3, '深海駅で待つ', cthulhu),
  buildRow(4, '深海の晩餐会', {
    name: 'マーダーミステリー',
    color: 'oklch(0.674 0.103 70)',
  }),
  buildRow(5, '深海を渡る忍び', {
    name: 'シノビガミ',
    color: 'oklch(0.674 0.103 150)',
  }),
  buildRow(6, '深海の庭', cthulhu),
];

/** Story で、クイック検索の検索に、名前に言葉を含む行を返す。戻り値で元に戻す。 */
export const mockQuickSearch = ({
  mode = 'success',
}: MockQuickSearchOptions = {}) => {
  const originalFetch = window.fetch;
  let hasFailed = false;
  window.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith('/api/scenarios/search?')) {
      return originalFetch(input, init);
    }
    await waitForMockAction();
    if (mode === 'failed' || (mode === 'failedOnce' && !hasFailed)) {
      hasFailed = true;
      return new Response(null, { status: 503 });
    }
    const params = new URLSearchParams(url.slice(url.indexOf('?')));
    const found = quickSearchRows.filter(({ name }) =>
      name.includes(params.get('q') ?? ''),
    );
    return Response.json({
      scenarios: found.slice(0, Number(params.get('limit'))),
      totalCount: found.length === quickSearchRows.length ? 12 : found.length,
    });
  };
  return () => {
    window.fetch = originalFetch;
  };
};
