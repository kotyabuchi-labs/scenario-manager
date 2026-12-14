import { useState } from 'react';
import { userEvent, within } from 'storybook/test';

import { ScenarioKeywordSearch } from '../ScenarioListPanel/ScenarioKeywordSearch';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/一覧/Components/SearchQueryInput',
  component: ScenarioKeywordSearch,
  args: {
    value: '',
    onChange: () => {},
    onSubmit: () => {},
    systems: [{ systemId: 'coc', name: 'クトゥルフ神話TRPG' }],
    tags: [
      { tagId: 'exploration', name: '探索' },
      { tagId: 'horror', name: 'ホラー' },
      { tagId: 'gore', name: 'グロ' },
      { tagId: 'light-horror', name: 'ホラー（軽め）' },
      { tagId: 'psycho-horror', name: 'サイコホラー' },
      { tagId: 'japanese-horror', name: '和風ホラー' },
    ],
  },
  render: function Render({ value: initialValue, ...args }) {
    const [value, setValue] = useState(initialValue);
    return (
      <ScenarioKeywordSearch {...args} value={value} onChange={setValue} />
    );
  },
} satisfies Meta<typeof ScenarioKeywordSearch>;

export default meta;
type Story = StoryObj<typeof meta>;

const openCompletions: NonNullable<Story['play']> = async ({
  canvasElement,
}) => {
  await userEvent.click(
    within(canvasElement).getByRole('combobox', { name: 'フリーワード検索' }),
  );
  await userEvent.keyboard('{End}');
};

export const Default: Story = { name: '既定' };

export const FilterKeys: Story = {
  name: '絞り込みのキー',
  args: { value: 'ta' },
  play: openCompletions,
};

export const TagNames: Story = {
  name: 'タグ名',
  args: { value: '深海 tags:探索,ホ' },
  play: openCompletions,
};

export const Categories: Story = {
  name: '分類',
  args: { value: 'author:山田 is:' },
  play: openCompletions,
};

export const Highlighted: Story = {
  name: '強調',
  args: { value: '深海 tags:ホラー,探索 players:2-4' },
};

export const HighlightedExclusions: Story = {
  name: '除外の強調',
  args: { value: '深海 -霧 tags:ホラー -tags:グロ -is:fav -author:山田' },
};

export const ExclusionKeys: Story = {
  name: '除外のキー',
  args: { value: 'tags:ホラー -ta' },
  play: openCompletions,
};

export const UnknownName: Story = {
  name: '不明な名前',
  args: {
    value: '深海 tags:ホラー,探索 players:2-4 tags:深淵系',
    unmatched: ['tags:深淵系'],
  },
};
