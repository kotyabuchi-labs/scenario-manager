import { useState } from 'react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import { systems, tags } from '../ScenarioListPanel/fixtures';
import { ScenarioFilters, type ScenarioFiltersProps } from './ScenarioFilters';

import { useFilterState } from '@/components/blocks/FilterPanel';

import type { Meta, StoryObj } from '@storybook/react';

type PreviewProps = Pick<
  ScenarioFiltersProps,
  'systems' | 'tags' | 'categoryCounts'
>;

/** 実際の即時適用フック（URL 同期）で操作できる常設パネル */
const ImmediateFilters = (props: PreviewProps) => {
  const filterState = useFilterState();
  const [resetKey, setResetKey] = useState(0);
  return (
    <ScenarioFilters
      {...props}
      filterState={filterState}
      canClear={filterState.activeFilterCount > 0}
      onClear={() => {
        filterState.clearAll();
        setResetKey((key) => key + 1);
      }}
      resetKey={resetKey}
    />
  );
};

const meta = {
  title: 'Pages/Scenarios/一覧/Components/ScenarioFilters',
  component: ImmediateFilters,
  tags: ['autodocs'],
  args: { systems, tags },
  parameters: { layout: 'fullscreen', nextjs: { appDirectory: true } },
  decorators: [
    (Story, { parameters }) => (
      <NuqsTestingAdapter
        searchParams={parameters.searchParams ?? ''}
        hasMemory
      >
        <div style={{ background: 'var(--colors-bg-page)', padding: 24 }}>
          {/* 実画面の列幅（sizes.sidePanelWidth = 312px） */}
          <div style={{ width: 312, maxWidth: '100%' }}>
            <Story />
          </div>
        </div>
      </NuqsTestingAdapter>
    ),
  ],
} satisfies Meta<typeof ImmediateFilters>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 操作するとすぐ URL（検索条件）へ反映する。確定ボタンは無い */
export const Default: Story = { name: '既定' };

export const WithActiveFilters: Story = {
  name: '条件あり',
  parameters: {
    searchParams:
      '?systems=coc7,emo&tags=closed,horror&minPlayer=3&maxPlayer=5&minPlaytime=4&maxPlaytime=8',
  },
};

/** ログイン中は個人の分類を件数付きで選べる */
export const WithCategoryCounts: Story = {
  name: '分類の件数つき',
  args: {
    categoryCounts: { all: 128, fav: 12, played: 34, unplayed: 94 },
  },
};

/** 未ログイン時は「すべて」だけ件数を表示する */
export const LoggedOutCategories: Story = {
  name: '未ログインの分類',
  args: {
    categoryCounts: {
      all: 128,
      fav: null,
      played: null,
      unplayed: null,
    },
  },
};

/** ログイン中に件数の取得だけが失敗すると、件数を出さずに分類を選べる */
export const UnknownCategoryCounts: Story = {
  name: '分類の件数の取得に失敗',
  args: {
    categoryCounts: {
      all: 'unavailable',
      fav: 'unavailable',
      played: 'unavailable',
      unplayed: 'unavailable',
    },
  },
};

/** システム・タグが少ない（「他N件を表示」が出ない）、タグなし */
export const FewOptions: Story = {
  name: '選択肢が少ない',
  args: { systems: systems.slice(0, 3), tags: [] },
};
