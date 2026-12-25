import { render, screen } from '@testing-library/react';
import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getScenarioDetail } from '../adapter';
import { ScenarioStats } from './ScenarioDetailPanel/ScenarioStats';

const { rows } = vi.hoisted(() => ({
  rows: { scenarios: {}, user_reviews: [] as { rating: number | null }[] },
}));
vi.mock('@/lib/supabase/server', () => ({
  createDbClient: async () => ({
    from: (table: keyof typeof rows) => {
      const response = { data: rows[table], error: null };
      const eq = () =>
        Object.assign(Promise.resolve(response), {
          maybeSingle: async () => response,
        });
      return { select: () => ({ eq }) };
    },
  }),
}));

/** 保存されているレビューの評価から、詳細に出る平均評価を読む。 */
const showAverage = async (ratings: (number | null)[]) => {
  rows.user_reviews = ratings.map((rating) => ({ rating }));
  const result = await getScenarioDetail('scenario');
  if (!result.success || isNil(result.data))
    throw new Error('シナリオを読み込めませんでした');
  const { unmount } = render(
    <ScenarioStats scenario={result.data} playedCount={0} />,
  );
  const average = screen
    .getByText('平均評価')
    .parentElement?.querySelector('dd')?.textContent;
  unmount();
  return average;
};

beforeEach(() => {
  rows.scenarios = { scenario_id: 'scenario', scenarioTags: [] };
});

describe('平均評価', () => {
  it(
    '評価の付いたレビューだけの平均を、小数第2位を四捨五入して表示する',
    { meta: { criteria: ['scenarios.review.average.rated-only'] } },
    async () => {
      expect(await showAverage([4])).toBe('4.0');
      expect(await showAverage([5, null, 4, null])).toBe('4.5');
      expect(await showAverage([5, 5, 4])).toBe('4.7');
      expect(await showAverage([5, 4, 4])).toBe('4.3');
      // 平均がちょうど 4.35（20件で合計 87）
      expect(
        await showAverage([
          ...Array<number>(7).fill(5),
          ...Array<number>(13).fill(4),
        ]),
      ).toBe('4.4');
    },
  );

  it(
    '評価の付いたレビューが無ければ「—」を表示する',
    { meta: { criteria: ['scenarios.review.average.none'] } },
    async () => {
      expect(await showAverage([])).toBe('—');
      expect(await showAverage([null, null])).toBe('—');
    },
  );
});
