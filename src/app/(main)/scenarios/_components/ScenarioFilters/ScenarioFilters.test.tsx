import { useState } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing';
import { describe, expect, it, vi } from 'vitest';

import { ScenarioFilters } from './ScenarioFilters';

import { useFilterState } from '@/components/blocks/FilterPanel';

import type { ScenarioCategoryCounts } from '../../interface';

const systems = [
  { systemId: 'coc7', name: 'CoC 7版' },
  { systemId: 'sw25', name: 'ソード・ワールド2.5' },
  { systemId: 'emo', name: 'エモクロアTRPG' },
  { systemId: 'ins', name: 'インセイン' },
  { systemId: 'dx', name: 'ダブルクロス' },
  { systemId: 'coc6', name: 'CoC 6版' },
];
const tags = [{ tagId: 'horror', name: 'ホラー' }];

// ScenarioListPanel と同じく、クリアのたびに resetKey を増やす
const Filters = ({
  categoryCounts,
  onRequireLogin,
}: {
  categoryCounts?: ScenarioCategoryCounts | undefined;
  onRequireLogin?: (() => void) | undefined;
}) => {
  const filterState = useFilterState();
  const [resetKey, setResetKey] = useState(0);
  return (
    <ScenarioFilters
      systems={systems}
      tags={tags}
      filterState={filterState}
      canClear={filterState.activeFilterCount > 0}
      onClear={() => {
        filterState.clearAll();
        setResetKey((key) => key + 1);
      }}
      resetKey={resetKey}
      categoryCounts={categoryCounts}
      onRequireLogin={onRequireLogin}
    />
  );
};

const setup = (searchParams = '') => {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const view = (query: string) => (
    <NuqsTestingAdapter
      searchParams={query}
      hasMemory
      onUrlUpdate={onUrlUpdate}
    >
      <Filters />
    </NuqsTestingAdapter>
  );
  const { rerender } = render(view(searchParams));
  return {
    user: userEvent.setup(),
    onUrlUpdate,
    navigate: (query: string) => rerender(view(query)),
  };
};

const waitDebounce = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 400));
  });

describe('ScenarioFilters（常設の絞り込みパネル）', () => {
  it('分類件数とログイン要求をFilterPanelへ渡す', async () => {
    const onRequireLogin = vi.fn();
    const user = userEvent.setup();
    render(
      <NuqsTestingAdapter hasMemory>
        <Filters
          categoryCounts={{
            all: 128,
            fav: null,
            played: null,
            unplayed: null,
          }}
          onRequireLogin={onRequireLogin}
        />
      </NuqsTestingAdapter>,
    );

    expect(screen.getByRole('radiogroup', { name: '分類' })).toBeVisible();
    await user.click(screen.getByRole('radio', { name: 'お気に入り' }));
    expect(onRequireLogin).toHaveBeenCalledTimes(1);
  });

  it('「絞り込み」の見出しを持つ補足領域で、確定ボタンを置かない', () => {
    setup();
    const panel = screen.getByRole('region', { name: '絞り込み' });
    expect(
      within(panel).getByRole('heading', { level: 2, name: '絞り込み' }),
    ).toBeVisible();
    expect(
      within(panel).getByRole('group', { name: 'システム' }),
    ).toBeVisible();
    expect(
      within(panel).getByRole('group', { name: 'プレイ人数' }),
    ).toBeVisible();
    expect(
      within(panel).queryByRole('region', { name: '条件' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'この条件で検索' }),
    ).not.toBeInTheDocument();
  });

  it('チェックした時点でシステムとタグをURLへ反映し、並び替えは維持する', async () => {
    const { user, onUrlUpdate } = setup('?sort=oldest');

    await user.click(
      screen.getByRole('checkbox', { name: 'CoC 7版（指定なし）' }),
    );
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    expect(onUrlUpdate.mock.calls[0]?.[0].searchParams.get('systems')).toBe(
      'coc7',
    );
    expect(onUrlUpdate.mock.calls[0]?.[0].searchParams.get('sort')).toBe(
      'oldest',
    );
    expect(onUrlUpdate.mock.calls[0]?.[0].options).toMatchObject({
      history: 'push',
      shallow: true,
      scroll: false,
    });

    await user.click(
      screen.getByRole('checkbox', { name: 'ホラー（指定なし）' }),
    );
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(2));
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('tags')).toBe(
      'horror',
    );
    expect(
      screen.getByRole('checkbox', { name: 'CoC 7版（含む）' }),
    ).toBeChecked();
  });

  it('選択済みのシステムを除外へ移し、他の条件を維持する', async () => {
    const { user, onUrlUpdate } = setup('?systems=coc7&tags=horror');
    expect(
      screen.getByRole('checkbox', { name: 'CoC 7版（含む）' }),
    ).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'CoC 7版（含む）' }));
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    expect(onUrlUpdate.mock.calls[0]?.[0].searchParams.has('systems')).toBe(
      false,
    );
    expect(onUrlUpdate.mock.calls[0]?.[0].searchParams.get('notSystems')).toBe(
      'coc7',
    );
    expect(onUrlUpdate.mock.calls[0]?.[0].searchParams.get('tags')).toBe(
      'horror',
    );
  });

  it('スライダーは連続した操作を1回の検索にまとめて反映し、範囲を見出し行に出す', async () => {
    const { user, onUrlUpdate } = setup();
    const [minPlayer] = await screen.findAllByRole('slider', {
      name: 'プレイ人数',
    });
    expect(screen.getByText('1〜10人+')).toBeVisible();
    minPlayer?.focus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(screen.getByText('3〜10人+')).toBeVisible();
    expect(onUrlUpdate).not.toHaveBeenCalled();

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    expect(onUrlUpdate.mock.calls[0]?.[0].searchParams.get('minPlayer')).toBe(
      '3',
    );
    expect(onUrlUpdate.mock.calls[0]?.[0].searchParams.has('maxPlayer')).toBe(
      false,
    );
    await waitDebounce();
    expect(onUrlUpdate).toHaveBeenCalledTimes(1);
  });

  it('クリアで条件をすべて外し、人数と時間の表示も制限なしへ戻す', async () => {
    const { user, onUrlUpdate } = setup(
      '?systems=coc7&minPlayer=3&maxPlayer=5&minPlaytime=4&maxPlaytime=8',
    );
    expect(screen.getByText('3〜5人')).toBeVisible();
    expect(screen.getByText('4〜8時間')).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'フィルターをクリア' }),
    );
    await waitFor(() => {
      expect(screen.getByText('1〜10人+')).toBeVisible();
      expect(screen.getByText('1〜20時間+')).toBeVisible();
    });
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    expect(onUrlUpdate.mock.calls[0]?.[0].queryString).toBe('');
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'フィルターをクリア' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('スライダー操作の反映待ち中にクリアしても、表示を戻し古い条件を復活させない', async () => {
    const { user, onUrlUpdate } = setup('?systems=coc7');
    const [minPlayer] = await screen.findAllByRole('slider', {
      name: 'プレイ人数',
    });
    minPlayer?.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('2〜10人+')).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'フィルターをクリア' }),
    );
    expect(screen.getByText('1〜10人+')).toBeVisible();
    await waitDebounce();
    expect(onUrlUpdate).toHaveBeenCalledTimes(1);
    expect(onUrlUpdate.mock.lastCall?.[0].queryString).toBe('');
    expect(screen.getByText('1〜10人+')).toBeVisible();
  });

  it('URLを戻すとチェックと範囲の表示を同期する', async () => {
    const { navigate, onUrlUpdate } = setup('?systems=coc7&minPlayer=3');
    navigate('?systems=sw25&minPlayer=2&maxPlayer=4&maxPlaytime=3');
    await waitFor(() =>
      expect(
        screen.getByRole('checkbox', { name: 'ソード・ワールド2.5（含む）' }),
      ).toBeChecked(),
    );
    expect(
      screen.getByRole('checkbox', { name: 'CoC 7版（指定なし）' }),
    ).not.toBeChecked();
    expect(screen.getByText('2〜4人')).toBeVisible();
    expect(screen.getByText('1〜3時間')).toBeVisible();
    expect(onUrlUpdate).not.toHaveBeenCalled();
  });

  it('システムが多いときは残りを「他N件を表示」で開閉できる', async () => {
    const { user } = setup();
    expect(
      screen.queryByRole('checkbox', { name: 'CoC 6版（指定なし）' }),
    ).not.toBeInTheDocument();
    const more = screen.getByRole('button', { name: '他1件を表示' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await user.click(more);
    expect(
      screen.getByRole('checkbox', { name: 'CoC 6版（指定なし）' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: '閉じる' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });
});
