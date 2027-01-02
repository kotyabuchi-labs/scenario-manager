import { composeStories } from '@storybook/react';
import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';

import * as stories from './ScenarioCard.stories';
import { createScenario } from './ScenarioListPanel/fixtures';

const { Default, Preview } = composeStories(stories);

it('一覧のシナリオ名は既定でレベル2の見出しになる', () => {
  render(<Default />);

  expect(
    screen.getByRole('heading', { name: '海辺のあいまいな約束', level: 2 }),
  ).toBeVisible();
});

it(
  'シナリオ名・システム・プレイ人数・プレイ時間・タグを出し、平均評価は出さない',
  {
    meta: { criteria: ['scenarios.browse.list.card-content'] },
  },
  () => {
    const scenario = {
      ...createScenario({
        name: '霧の港町',
        minPlayer: 3,
        maxPlayer: 4,
        minPlaytime: 180,
        maxPlaytime: 300,
        averageRating: 4.7,
        reviewCount: 9,
      }),
      system: { name: 'エモクロアTRPG', color: '' },
    };
    render(<Default scenario={scenario} />);

    const card = within(screen.getByRole('article'));
    expect(card.getByRole('heading', { name: '霧の港町' })).toBeVisible();
    expect(card.getByText('エモクロアTRPG')).toBeVisible();
    expect(card.getByText('3〜4人')).toBeVisible();
    expect(card.getByText('3〜5時間')).toBeVisible();
    expect(card.getByText('クローズド')).toBeVisible();
    expect(card.getByText('現代日本')).toBeVisible();
    expect(card.queryByText(/4\.7|評価|9件/)).not.toBeInTheDocument();
    expect(card.queryByLabelText(/4\.7|評価/)).not.toBeInTheDocument();
  },
);

it('タイトルから詳細へリンクし、お気に入りボタンはリンクの外にある', () => {
  render(<Default listHref="/scenarios?q=海辺" />);

  const card = within(screen.getByRole('article'));
  expect(
    card.getByRole('link', { name: '海辺のあいまいな約束' }),
  ).toHaveAttribute(
    'href',
    `/scenarios/01K0000000000000000000SCN1?${new URLSearchParams({ q: '海辺' })}`,
  );
  expect(
    card
      .getByRole('button', { name: '「海辺のあいまいな約束」をお気に入り' })
      .closest('a'),
  ).toBeNull();
});

it('プレビューは記事として表示され、リンクもボタンも持たない', () => {
  render(<Preview />);

  const card = within(screen.getByRole('article'));
  expect(
    card.getByRole('heading', { name: '海辺のあいまいな約束', level: 3 }),
  ).toBeVisible();
  expect(card.queryByRole('link')).not.toBeInTheDocument();
  expect(card.queryByRole('button')).not.toBeInTheDocument();
});

it('画像付きのカードでも見出しのシナリオ名を一度だけ読み上げる', () => {
  render(
    <Default
      scenario={{
        scenarioId: '01K0000000000000000000SCN1',
        isFavorite: false,
        name: '海辺のあいまいな約束',
        scenarioImageUrl: '/scenario-cover.png',
        system: { name: 'CoC 6版', color: '' },
        description: null,
        minPlayer: 3,
        maxPlayer: 4,
        minPlaytime: 180,
        maxPlaytime: 300,
      }}
    />,
  );
  expect(screen.getByAltText('')).toBeInTheDocument();
  expect(screen.getByRole('link')).toHaveAccessibleName('海辺のあいまいな約束');
});
