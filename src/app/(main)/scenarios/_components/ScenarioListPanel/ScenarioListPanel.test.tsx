import { composeStories } from '@storybook/react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { pageStoryUser } from '../../../../../../.storybook/components/PageStoryFrame';
import { SCENARIO_LIST_PATH } from '../../routePaths';
import { createScenario, scenarios, systems, tags } from './fixtures';
import {
  ScenarioListPanel,
  type ScenarioListPanelProps,
} from './ScenarioListPanel';
import * as stories from './ScenarioListPanel.stories';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import {
  useFilterDraft,
  useFilterState,
} from '@/components/blocks/FilterPanel';
import { AuthProvider } from '@/context';

import type { UrlUpdateEvent } from 'nuqs/adapters/testing';

const { Default, WithLoadMore, Empty } = composeStories(stories);

// 絞り込みパネルの見出しも h2 なので、詳細へのリンクを持つ見出しだけを数える。
const getCardTitles = () =>
  screen
    .getAllByRole('heading', { level: 2 })
    .filter((heading) => heading.querySelector('a[data-scenario-id]'));

type PanelProps = Partial<
  Omit<ScenarioListPanelProps, 'draftState' | 'filterState'>
>;

const Panel = (props: PanelProps) => (
  <ScenarioListPanel
    systems={systems}
    tags={tags}
    draftState={useFilterDraft()}
    filterState={useFilterState()}
    scenarios={scenarios.slice(0, 2)}
    totalCount={12}
    listHref={SCENARIO_LIST_PATH}
    sort="newest"
    onSortChange={() => {}}
    {...props}
  />
);

const setup = (props: PanelProps = {}, searchParams = '') => {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const view = (nextProps: PanelProps) => (
    <AuthProvider initialUser={pageStoryUser}>
      <Panel {...nextProps} />
    </AuthProvider>
  );
  const { rerender } = render(view(props), {
    wrapper: createQueryTestWrapper({
      queryClient: createTestQueryClient(),
      searchParams,
      onUrlUpdate,
    }),
  });
  return {
    user: userEvent.setup(),
    onUrlUpdate,
    update: (nextProps: PanelProps) => rerender(view(nextProps)),
  };
};

describe('ScenarioListPanel', () => {
  it('全件数と現在取得済みの一覧を区別し、各詳細へのリンクを表示する', () => {
    setup();
    expect(
      screen.getByRole('heading', { level: 1, name: 'シナリオ' }),
    ).toBeVisible();
    expect(screen.getByText('検索結果：12件')).toBeVisible();
    expect(getCardTitles()).toHaveLength(2);
    expect(
      screen.getByRole('link', { name: /海辺のあいまいな約束/ }),
    ).toHaveAttribute('href', '/scenarios/01K00000000000000000000SEA');
    expect(
      screen.getByRole('link', { name: /黄昏の街で、きみに問う/ }),
    ).toHaveAttribute('href', '/scenarios/01K0000000000000000000DYSK');
    expect(
      screen.queryByRole('button', { name: 'もっと見る' }),
    ).not.toBeInTheDocument();
  });

  it.each([
    ['古い順', 'oldest'],
    ['短時間順', 'playtime_asc'],
    ['長時間順', 'playtime_desc'],
  ])('並び替えの「%s」を選ぶと対応する検索値を通知する', async (label, value) => {
    const onSortChange = vi.fn();
    const { user } = setup({ onSortChange });
    await user.click(await screen.findByRole('combobox', { name: '並び替え' }));
    await user.click(await screen.findByRole('option', { name: label }));
    expect(onSortChange).toHaveBeenCalledExactlyOnceWith(value);
  });

  it('追加読込中は再実行を防ぎ、取得済みカードを残す', async () => {
    const onLoadMore = vi.fn();
    const { user, update } = setup({ hasMore: true, onLoadMore });
    await user.click(screen.getByRole('button', { name: 'もっと見る' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    update({ hasMore: true, isLoadingMore: true, onLoadMore });
    const loadingButton = screen.getByRole('button', { name: /読み込み中/ });
    expect(loadingButton).toHaveAttribute('aria-disabled', 'true');
    await user.click(loadingButton);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    expect(getCardTitles()).toHaveLength(2);
  });

  it.each([
    'grid',
    'compact',
  ] as const)('取得し直している間も、件数を知らせる領域は aria-busy の外に置く（%s）', (variant) => {
    const { update } = setup({ variant });
    update({ variant, isFetching: true, listHref: '/scenarios?q=海' });
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(
      screen.getByText('検索結果：12件').closest('[aria-busy="true"]'),
    ).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('検索結果：12件');
  });

  it('検索中は空結果を表示せず、読込状態を通知する', () => {
    setup({ scenarios: [], totalCount: 0, isLoading: true });
    const status = screen.getByRole('status', { name: '検索中' });
    expect(status.closest('[aria-busy="true"]')).toBeNull();
    expect(
      screen.queryByText('条件に一致するシナリオが見つかりませんでした'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '条件をリセット' }),
    ).not.toBeInTheDocument();
  });

  it('キーワードは入力中はURLを変えず、Enterで確定する', async () => {
    const { user, onUrlUpdate } = setup({}, '?systems=coc7&sort=oldest');
    const search = screen.getByRole('combobox', { name: 'フリーワード検索' });
    await user.clear(search);
    await user.type(search, '海辺');
    expect(onUrlUpdate).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    const update = onUrlUpdate.mock.calls[0]?.[0];
    expect(update?.searchParams.get('q')).toBe('海辺');
    expect(update?.searchParams.has('systems')).toBe(false);
    expect(update?.searchParams.get('sort')).toBe('oldest');
  });

  it('検索構文で絞り込み全体を置き換え、左の選択と同期する', async () => {
    const { user, onUrlUpdate } = setup(
      {},
      '?systems=coc7&author=変更前&is=fav',
    );
    const search = screen.getByRole('combobox', { name: 'フリーワード検索' });

    await user.clear(search);
    await user.type(search, 'tags:ホラー author:海 is:played');
    await user.keyboard('{Enter}');

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    const update = onUrlUpdate.mock.lastCall?.[0];
    expect(update?.searchParams.get('tags')).toBe('horror');
    expect(update?.searchParams.get('author')).toBe('海');
    expect(update?.searchParams.get('is')).toBe('played');
    expect(update?.searchParams.has('systems')).toBe(false);

    const panel = screen.getByRole('region', { name: '絞り込み' });
    await waitFor(
      () =>
        expect(
          within(panel).getByRole('checkbox', { name: 'ホラー（含む）' }),
        ).toBeChecked(),
      { timeout: 5000 },
    );
  });

  it('左でタグを除外・解除すると検索欄にも反映する', async () => {
    const { user } = setup({}, '?tags=horror');
    const search = screen.getByRole('combobox', { name: 'フリーワード検索' });
    const panel = screen.getByRole('region', { name: '絞り込み' });

    expect(search).toHaveValue('tags:ホラー ');
    const tag = within(panel).getByRole('checkbox', { name: 'ホラー（含む）' });
    // 検索欄と左の絞り込みはどちらも URL から状態を読むが、更新の経路が別なので反映の順番が前後する。
    // 検索欄だけでなく、左の行が次の状態に変わるのも待ってから操作する
    await user.click(tag);
    await waitFor(() => expect(search).toHaveValue('-tags:ホラー '));
    await user.click(
      await within(panel).findByRole('checkbox', { name: 'ホラー（除外）' }),
    );
    await waitFor(() => expect(search).toHaveValue(''));
    expect(
      await within(panel).findByRole('checkbox', {
        name: 'ホラー（指定なし）',
      }),
    ).toBeInTheDocument();
  });

  it('検索の書き方の入口と見つからない名前を検索欄に関連付けて通知する', () => {
    setup({}, '?unmatched=tags%3A存在しないタグ,systems%3A存在しないシステム');
    const search = screen.getByRole('combobox', { name: 'フリーワード検索' });
    const descriptionIds = search.getAttribute('aria-describedby')?.split(' ');

    expect(screen.getByRole('button', { name: '検索の書き方' })).toBeVisible();
    expect(descriptionIds).toEqual(
      expect.arrayContaining([expect.any(String)]),
    );
    expect(
      screen.getAllByRole('status').map(({ textContent }) => textContent),
    ).toContain(
      'タグ『存在しないタグ』は見つかりませんシステム『存在しないシステム』は見つかりません',
    );
  });

  it('絞り込みパネルのクリアで条件と入力中のキーワードをまとめて外す', async () => {
    const { user, onUrlUpdate } = setup({}, '?systems=coc7&q=海辺&sort=oldest');
    const panel = screen.getByRole('region', { name: '絞り込み' });
    const search = screen.getByRole('combobox', { name: 'フリーワード検索' });
    await user.type(search, 'の続編');
    await user.click(
      within(panel).getByRole('button', { name: 'フィルターをクリア' }),
    );
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    expect(onUrlUpdate.mock.calls[0]?.[0].queryString).toBe('?sort=oldest');
    await waitFor(() => expect(search).toHaveValue(''));
    expect(
      within(panel).getByRole('checkbox', {
        name: 'クトゥルフ神話TRPG（指定なし）',
      }),
    ).not.toBeChecked();
  });

  it('狭い幅用の「絞り込み」ボタンから、同じ絞り込みをシートで開ける', async () => {
    const { user } = setup({}, '?systems=coc7&tags=horror');
    await user.click(screen.getByRole('button', { name: /^絞り込み/ }));
    const dialog = await screen.findByRole('dialog', { name: '絞り込み' });
    expect(
      within(dialog).getByRole('checkbox', {
        name: 'クトゥルフ神話TRPG（含む）',
      }),
    ).toBeChecked();
    await user.click(
      within(dialog).getByRole('button', { name: '12件を表示' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('空結果から条件をリセットでき、登録の画面へ進める', async () => {
    const { user, onUrlUpdate } = setup(
      { scenarios: [], totalCount: 0 },
      '?systems=coc7&q=海辺',
    );
    expect(screen.getByText('検索結果：0件')).toBeVisible();
    await user.click(screen.getByRole('button', { name: '条件をリセット' }));
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    expect(onUrlUpdate.mock.calls[0]?.[0].queryString).toBe('');
    expect(
      screen.getByRole('link', { name: 'シナリオを登録する' }),
    ).toHaveAttribute('href', '/scenarios/new');
  });

  it.each([
    '?is=fav',
    '?notIs=fav',
  ])('未ログインで個人の分類がURLにある空状態はログイン導線を出す（%s）', (query) => {
    setup(
      {
        scenarios: [],
        totalCount: 0,
        categoryCounts: {
          all: 12,
          fav: null,
          played: null,
          unplayed: null,
        },
      },
      query,
    );

    expect(screen.getByText(/で絞り込むにはログインが必要です$/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'ログイン' })).toBeVisible();
  });

  it('画像と人数・時間がなくても長いタイトルと詳細リンクを保持する', () => {
    const name =
      '非常に長いシナリオ名でも詳細へ移動できることを確認する物語'.repeat(3);
    setup({
      scenarios: [
        createScenario({
          name,
          description: null,
          tags: [],
          minPlayer: null,
          maxPlayer: null,
          minPlaytime: null,
          maxPlaytime: null,
        }),
      ],
      totalCount: 1,
    });
    expect(screen.getByRole('heading', { name })).toBeVisible();
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      '/scenarios/01K00000000000000000000SEA',
    );
    expect(screen.getByText('No Image')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});

describe('操作用Story', () => {
  it('空の一覧では未確定のキーワードも条件をリセットで消せる', async () => {
    const user = userEvent.setup();
    render(<Empty />);
    await user.type(
      screen.getByRole('combobox', { name: 'フリーワード検索' }),
      '未確定の入力',
    );
    await user.click(screen.getByRole('button', { name: '条件をリセット' }));
    expect(
      screen.getByRole('combobox', { name: 'フリーワード検索' }),
    ).toHaveValue('');
  });

  it('キーワードは検索してから結果へ反映し、空結果からリセットできる', async () => {
    const user = userEvent.setup();
    render(<Default />);
    await user.type(
      screen.getByRole('combobox', { name: 'フリーワード検索' }),
      '存在しないタイトル',
    );
    expect(screen.getByText('検索結果：6件')).toBeVisible();
    await user.keyboard('{Enter}');
    await screen.findByText('検索結果：0件');
    await user.click(screen.getByRole('button', { name: '条件をリセット' }));
    await screen.findByText('検索結果：6件');
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'フリーワード検索' }),
      ).toHaveValue(''),
    );
  });

  it('絞り込みパネルのチェックはその場で結果へ反映する', async () => {
    const user = userEvent.setup();
    render(<Default />);
    expect(screen.getByText('検索結果：6件')).toBeVisible();
    const panel = screen.getByRole('region', { name: '絞り込み' });
    await user.click(
      within(panel).getByRole('checkbox', { name: /^エモクロアTRPG（/ }),
    );
    await waitFor(() =>
      expect(screen.getByText(/^検索結果：[0-5]件$/)).toBeVisible(),
    );
  });

  it('追加読込で残りのカードを表示し、最終ページでボタンを隠す', async () => {
    const user = userEvent.setup();
    render(<WithLoadMore />);
    expect(getCardTitles()).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: 'もっと見る' }));
    expect(getCardTitles()).toHaveLength(6);
    expect(
      screen.queryByRole('button', { name: 'もっと見る' }),
    ).not.toBeInTheDocument();
  });

  it('並び替えの選択に応じてカードの順番も変わる', async () => {
    const user = userEvent.setup();
    render(<Default />);
    expect(getCardTitles()[0]).toHaveTextContent('終末にさよなら');
    await user.click(await screen.findByRole('combobox', { name: '並び替え' }));
    await user.click(await screen.findByRole('option', { name: '古い順' }));
    await waitFor(() =>
      expect(getCardTitles()[0]).toHaveTextContent('海辺のあいまいな約束'),
    );
  });
});
