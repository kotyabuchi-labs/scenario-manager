import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import { scenarios, systems, tags } from '../ScenarioListPanel/fixtures';
import { useScenarioListFixture } from '../ScenarioListPanel/useScenarioListFixture';
import { useSearchQueryText } from '../useSearchQueryText';
import { ScenarioCompactPane } from './ScenarioCompactPane';

import type { Meta, StoryObj } from '@storybook/react';
import type { ScenarioListItem } from '../../interface';

type PreviewProps = {
  items?: ScenarioListItem[];
  selectedIndex?: number;
  isLoading?: boolean;
  defaultFilterOpen?: boolean;
  paginated?: boolean;
};

/** 実際のドラフトフックと、通信なしの一覧データで左ペインを再現する */
const Preview = ({
  items = scenarios,
  selectedIndex = 0,
  isLoading = false,
  defaultFilterOpen = false,
  paginated = false,
}: PreviewProps) => {
  const listProps = useScenarioListFixture(items, paginated);
  const selected = items[selectedIndex];
  const searchQueryText = useSearchQueryText({
    committed: listProps.draftState.committed,
    systems,
    tags,
    commitWith: listProps.draftState.commitWith,
  });

  return (
    <div style={{ width: 330 }}>
      <ScenarioCompactPane
        systems={systems}
        tags={tags}
        searchQueryText={searchQueryText}
        {...listProps}
        isLoading={isLoading}
        defaultFilterOpen={defaultFilterOpen}
        {...(selected ? { selectedScenarioId: selected.scenarioId } : {})}
      />
    </div>
  );
};

const meta = {
  title: 'Pages/Scenarios/詳細/Components/ScenarioCompactPane',
  component: Preview,
  parameters: { layout: 'fullscreen', nextjs: { appDirectory: true } },
  decorators: [
    (Story, context) => (
      <NuqsTestingAdapter
        hasMemory
        searchParams={
          (context.parameters.searchParams as string | undefined) ?? ''
        }
      >
        <div style={{ background: 'var(--colors-bg-page)', padding: 24 }}>
          <Story />
        </div>
      </NuqsTestingAdapter>
    ),
  ],
} satisfies Meta<typeof Preview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 詳細を開いている行が選択中（aria-current＋斜線） */
export const Default: Story = { name: '既定' };

/** 適用中の条件がある状態。チップから条件を外せる */
export const WithActiveFilters: Story = {
  name: '条件あり',
  parameters: {
    searchParams:
      '?systems=coc7,emo&minPlayer=2&maxPlayer=4&minPlaytime=3&author=海&is=fav&unmatched=tags%3A未登録',
  },
  args: { selectedIndex: -1 },
};

/** 絞り込みパネルを重ねて開いた状態 */
export const FilterOpen: Story = {
  name: '絞り込みを開いた状態',
  parameters: { searchParams: '?systems=coc7' },
  args: { defaultFilterOpen: true },
};

export const WithExclusions: Story = {
  name: '除外あり',
  parameters: {
    searchParams: '?notTags=horror&notIs=fav&notAuthor=山田&notQ=霧',
  },
};

export const WithLoadMore: Story = {
  name: 'もっと見るあり',
  args: { paginated: true },
};
export const Loading: Story = { name: '読み込み中', args: { isLoading: true } };
export const Empty: Story = { name: '空', args: { items: [] } };
