import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { describe, expect, it, vi } from 'vitest';

import { scenarios, systems, tags } from '../ScenarioListPanel/fixtures';
import { useSearchQueryText } from '../useSearchQueryText';
import { ScenarioCompactPane } from './ScenarioCompactPane';

import { useFilterDraft } from '@/components/blocks/FilterPanel';

const Pane = ({ selectedScenarioId }: { selectedScenarioId?: string }) => {
  const draftState = useFilterDraft();
  const searchQueryText = useSearchQueryText({
    committed: draftState.committed,
    systems,
    tags,
    commitWith: draftState.commitWith,
  });

  return (
    <ScenarioCompactPane
      systems={systems}
      tags={tags}
      draftState={draftState}
      searchQueryText={searchQueryText}
      scenarios={scenarios.slice(0, 3)}
      totalCount={12}
      categoryCounts={{ all: 13, fav: 1, played: 2, unplayed: 11 }}
      listHref="/scenarios?systems=coc7"
      {...(selectedScenarioId ? { selectedScenarioId } : {})}
    />
  );
};

const setup = (searchParams = '', selectedScenarioId?: string) => {
  const onUrlUpdate = vi.fn();
  render(
    <NuqsTestingAdapter
      hasMemory
      searchParams={searchParams}
      onUrlUpdate={onUrlUpdate}
    >
      <Pane {...(selectedScenarioId ? { selectedScenarioId } : {})} />
    </NuqsTestingAdapter>,
  );
  return { user: userEvent.setup(), onUrlUpdate };
};

describe('ScenarioCompactPane', () => {
  it('除外チップを外すとその条件だけが検索欄とURLから消える', async () => {
    const { user, onUrlUpdate } = setup(
      '?notTags=horror&notIs=fav&notAuthor=山田&notQ=霧',
    );
    const list = screen.getByRole('list', { name: '適用中の条件' });
    expect(within(list).getByText('ホラーを除く')).toBeVisible();
    expect(within(list).getByText('お気に入り以外')).toBeVisible();
    expect(within(list).getByText('作者『山田』以外')).toBeVisible();
    await user.click(
      within(list).getByRole('button', {
        name: '条件「『霧』を含まない」を外す',
      }),
    );
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    const { searchParams } = onUrlUpdate.mock.lastCall?.[0] ?? {};
    expect(searchParams?.has('notQ')).toBe(false);
    expect(searchParams?.get('notTags')).toBe('horror');
    expect(searchParams?.get('notIs')).toBe('fav');
    expect(searchParams?.get('notAuthor')).toBe('山田');
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'フリーワード検索' }),
      ).toHaveValue('-author:山田 -tags:ホラー -is:fav '),
    );
  });

  it('検索条件付きの一覧へのリンクと見出し、件数、絞り込みを表示する', () => {
    setup();
    expect(screen.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      '/scenarios?systems=coc7',
    );
    expect(screen.getByRole('heading', { name: 'シナリオ' })).toBeVisible();
    expect(screen.getByText('12')).toBeVisible();
    expect(screen.getByRole('button', { name: '絞り込み' })).toBeVisible();
  });

  it(
    'システム・名前・補足の3段を表示し、選択状態と検索条件を行リンクに反映する',
    {
      meta: {
        criteria: [
          'scenarios.browse.two-pane.selected-row',
          'scenarios.browse.a11y.selected-row-current',
        ],
      },
    },
    () => {
      setup('', 'scenario-twilight');
      const selected = screen.getByRole('link', {
        name: /黄昏の街で、きみに問う/,
      });
      expect(selected).toHaveAttribute('aria-current', 'page');
      expect(selected).toHaveTextContent(
        'クトゥルフ神話TRPG黄昏の街で、きみに問う2〜3人 ・ 1〜2時間',
      );
      const other = screen.getByRole('link', { name: /海辺のあいまいな約束/ });
      expect(other).not.toHaveAttribute('aria-current');
      expect(other).toHaveAttribute(
        'href',
        '/scenarios/scenario-seaside?systems=coc7',
      );
    },
  );

  it('適用中の条件をチップで表示し、外すと確定条件から除く', async () => {
    const { user } = setup('?systems=coc7,emo&minPlayer=2&maxPlayer=4');
    const list = screen.getByRole('list', { name: '適用中の条件' });
    expect(within(list).getAllByRole('button')).toHaveLength(3);
    expect(
      screen.getByRole('button', { name: /^絞り込み\s*3件適用中$/ }),
    ).toBeVisible();

    await user.click(
      screen.getByRole('button', { name: '条件「クトゥルフ神話TRPG」を外す' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', {
          name: '条件「クトゥルフ神話TRPG」を外す',
        }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole('button', { name: '条件「エモクロアTRPG」を外す' }),
    ).toBeVisible();
  });

  it(
    'チップを外すと、次のチップへフォーカスが移る',
    {
      meta: { criteria: ['scenarios.browse.a11y.chip-focus-next'] },
    },
    async () => {
      const { user } = setup('?systems=coc7,emo&tags=horror');
      await user.click(
        screen.getByRole('button', { name: '条件「エモクロアTRPG」を外す' }),
      );
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: '条件「ホラー」を外す' }),
        ).toHaveFocus(),
      );
    },
  );

  it(
    '並びの最後のチップを外すと、前のチップへフォーカスが移る',
    {
      meta: { criteria: ['scenarios.browse.a11y.chip-focus-last'] },
    },
    async () => {
      const { user } = setup('?systems=coc7,emo&tags=horror');
      await user.click(
        screen.getByRole('button', { name: '条件「ホラー」を外す' }),
      );
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: '条件「エモクロアTRPG」を外す' }),
        ).toHaveFocus(),
      );
    },
  );

  it(
    'ただ1つ残ったチップを外すと、絞り込みボタンへフォーカスが移る',
    {
      meta: { criteria: ['scenarios.browse.a11y.chip-focus-none'] },
    },
    async () => {
      const { user } = setup('?systems=coc7');
      await user.click(
        screen.getByRole('button', {
          name: '条件「クトゥルフ神話TRPG」を外す',
        }),
      );
      await waitFor(() =>
        expect(screen.getByRole('button', { name: /^絞り込み/ })).toHaveFocus(),
      );
    },
  );

  it('チップを外すと、検索欄も更新後の確定条件へ同期する', async () => {
    const { user, onUrlUpdate } = setup('?systems=coc7');
    const search = screen.getByRole('combobox', { name: 'フリーワード検索' });
    await user.type(search, '海辺');
    await user.click(
      screen.getByRole('button', { name: '条件「クトゥルフ神話TRPG」を外す' }),
    );
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    const { searchParams } = onUrlUpdate.mock.lastCall?.[0] ?? {};
    expect(searchParams?.has('q')).toBe(false);
    await waitFor(() => expect(search).toHaveValue(''));
  });

  it('検索欄は Enter で確定し、適用中の条件を保つ', async () => {
    const { user, onUrlUpdate } = setup('?systems=coc7');
    const search = screen.getByRole('combobox', { name: 'フリーワード検索' });
    await user.clear(search);
    await user.type(search, '海辺 system:クトゥルフ神話TRPG');
    expect(onUrlUpdate).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    const { searchParams } = onUrlUpdate.mock.lastCall?.[0] ?? {};
    expect(searchParams?.get('q')).toBe('海辺');
    expect(searchParams?.get('systems')).toBe('coc7');
    expect(
      screen.getByRole('button', { name: '条件「クトゥルフ神話TRPG」を外す' }),
    ).toBeVisible();
  });

  it('検索構文で既存条件を置き換え、確定後は構文を表示する', async () => {
    const { user, onUrlUpdate } = setup('?systems=coc7&author=変更前');
    const search = screen.getByRole('combobox', { name: 'フリーワード検索' });

    expect(search).toHaveValue('author:変更前 system:クトゥルフ神話TRPG ');
    await user.clear(search);
    await user.type(search, 'tags:ホラー is:unplayed');
    await user.keyboard('{Enter}');

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    const { searchParams } = onUrlUpdate.mock.lastCall?.[0] ?? {};
    expect(searchParams?.get('tags')).toBe('horror');
    expect(searchParams?.get('is')).toBe('unplayed');
    expect(searchParams?.has('systems')).toBe(false);
    expect(searchParams?.has('author')).toBe(false);
    await waitFor(() => expect(search).toHaveValue('tags:ホラー is:unplayed '));
  });

  it('見つからない指定を検索欄の下で通知する', () => {
    setup('?unmatched=tags%3A存在しないタグ');
    expect(
      screen.getAllByRole('status').map(({ textContent }) => textContent),
    ).toContain('タグ『存在しないタグ』は見つかりません');
  });

  it('条件の指定がないときは要約を表示し、チップを出さない', () => {
    setup();
    expect(screen.getByText('条件なし')).toBeVisible();
    expect(
      screen.queryByRole('list', { name: '適用中の条件' }),
    ).not.toBeInTheDocument();
  });

  it('フリーワードだけ指定したときは確定した検索語を要約する', () => {
    setup('?q=深海');
    expect(screen.getByText('検索語「深海」')).toBeVisible();
  });

  it('絞り込みボタンでパネルを開き、Escape で閉じてボタンへフォーカスを戻す', async () => {
    const { user } = setup();
    const trigger = screen.getByRole('button', { name: '絞り込み' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: '絞り込み' });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-controls', dialog.id);
    expect(
      within(dialog).getByRole('button', { name: '12件を表示' }),
    ).toBeVisible();

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(trigger).toHaveAttribute('aria-expanded', 'false'),
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('パネルで選んだ条件は適用するまで確定せず、閉じると破棄する', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: '絞り込み' }));
    const dialog = await screen.findByRole('dialog', { name: '絞り込み' });

    await user.click(
      within(dialog).getByRole('checkbox', {
        name: 'クトゥルフ神話TRPG（指定なし）',
      }),
    );
    expect(
      within(dialog).getByRole('button', { name: 'この条件で表示' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('list', { name: '適用中の条件' }),
    ).not.toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: '絞り込みを閉じる' }),
    );
    await user.click(screen.getByRole('button', { name: '絞り込み' }));
    const reopened = await screen.findByRole('dialog', { name: '絞り込み' });
    expect(
      within(reopened).getByRole('checkbox', {
        name: 'クトゥルフ神話TRPG（指定なし）',
      }),
    ).not.toBeChecked();
  });

  it(
    'パネルの外を押しても閉じず、選んだ条件を残す',
    {
      meta: { criteria: ['scenarios.browse.two-pane.filter-outside-keeps'] },
    },
    async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: '絞り込み' }));
      const dialog = await screen.findByRole('dialog', { name: '絞り込み' });
      const system = within(dialog).getByRole('checkbox', {
        name: 'クトゥルフ神話TRPG（指定なし）',
      });
      await user.click(system);
      expect(system).toBeChecked();

      // 閉じる処理は押した少しあとに走るので、右の詳細に入力し終えてから確かめる
      render(<textarea aria-label="右の詳細の入力欄" />);
      const outside = screen.getByRole('textbox', { name: '右の詳細の入力欄' });
      await user.type(outside, '参加したいです');
      expect(outside).toHaveValue('参加したいです');

      expect(dialog).toBeVisible();
      expect(system).toBeChecked();
    },
  );

  it(
    '上限を超える条件を適用しても選択を保持してパネルを閉じない',
    {
      meta: {
        criteria: ['scenarios.browse.validation.query-too-long#compact-filter'],
      },
    },
    async () => {
      // 「q=」と合わせてちょうど 8000 文字
      const { user, onUrlUpdate } = setup(`?q=${'a'.repeat(7998)}`);
      await user.click(screen.getByRole('button', { name: /絞り込み/ }));
      const dialog = await screen.findByRole('dialog', { name: '絞り込み' });
      await user.click(
        within(dialog).getByRole('checkbox', {
          name: 'エモクロアTRPG（指定なし）',
        }),
      );
      await user.click(
        within(dialog).getByRole('button', { name: 'この条件で表示' }),
      );

      expect(dialog).toBeVisible();
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        '検索条件が多すぎます。条件をいくつか外してから、もう一度お試しください。',
      );
      expect(
        within(dialog).getByRole('checkbox', { name: /エモクロアTRPG/ }),
      ).toBeChecked();
      expect(onUrlUpdate).not.toHaveBeenCalled();
    },
  );

  it('適用すると条件を確定してパネルを閉じる', async () => {
    const { user } = setup();
    const trigger = screen.getByRole('button', { name: '絞り込み' });
    await user.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: '絞り込み' });
    await user.click(
      within(dialog).getByRole('checkbox', {
        name: 'エモクロアTRPG（指定なし）',
      }),
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'この条件で表示' }),
    );

    await waitFor(() =>
      expect(trigger).toHaveAttribute('aria-expanded', 'false'),
    );
    expect(
      await screen.findByRole('button', {
        name: '条件「エモクロアTRPG」を外す',
      }),
    ).toBeVisible();
  });

  it('ドラフトで2回押した除外を確定し、分類の除外はラジオに出さない', async () => {
    const { user, onUrlUpdate } = setup('?notIs=fav');
    await user.click(screen.getByRole('button', { name: /^絞り込み/ }));
    const dialog = await screen.findByRole('dialog', { name: '絞り込み' });
    expect(
      within(dialog).getByRole('radio', { name: /^すべて/ }),
    ).toBeChecked();
    expect(
      within(dialog).getByRole('radio', { name: /^お気に入り/ }),
    ).not.toBeChecked();
    const tag = within(dialog).getByRole('checkbox', {
      name: 'ホラー（指定なし）',
    });
    await user.click(tag);
    await user.click(tag);
    expect(tag).toHaveAccessibleName('ホラー（除外）');
    expect(onUrlUpdate).not.toHaveBeenCalled();
    await user.click(
      within(dialog).getByRole('button', { name: 'この条件で表示' }),
    );
    expect(
      await screen.findByRole('button', { name: '条件「ホラーを除く」を外す' }),
    ).toBeVisible();
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'フリーワード検索' }),
      ).toHaveValue('-tags:ホラー -is:fav '),
    );
  });
});
