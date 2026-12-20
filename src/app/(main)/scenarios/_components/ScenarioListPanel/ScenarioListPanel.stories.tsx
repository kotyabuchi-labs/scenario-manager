import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { expect, userEvent, within } from 'storybook/test';

import { pageStoryUser } from '../../../../../../.storybook/components/PageStoryFrame';
import { createScenario, scenarios, systems, tags } from './fixtures';
import { ScenarioListPanel } from './ScenarioListPanel';
import { useScenarioListFixture } from './useScenarioListFixture';

import { AuthProvider } from '@/context';
import { SEARCH_QUERY_TOO_LONG_MESSAGE } from '@/lib/searchQueryLength';

import type { Meta, StoryObj } from '@storybook/react';
import type { ScenarioListItem } from '../../interface';

type PreviewProps = {
  paginated?: boolean;
  isLoading?: boolean;
  isLoadingMore?: boolean;
  onRetry?: () => void;
  items?: ScenarioListItem[];
  variant?: 'grid' | 'compact';
  width?: number | string;
};

/**
 * 実際のフィルターフック（即時適用・ドラフト）と、通信なしの一覧データを組み合わせた操作用fixture。
 * 幅 1072px 以上で左に常設の絞り込みパネル、それ未満は見出し行の「絞り込み」ボタン（シート）になる。
 */
const InteractivePanel = ({
  paginated = false,
  isLoading = false,
  isLoadingMore = false,
  items = scenarios,
  onRetry,
  variant = 'grid',
  width = 1280,
}: PreviewProps) => {
  const listProps = useScenarioListFixture(items, paginated);

  return (
    <div style={{ width, maxWidth: '100%' }}>
      <ScenarioListPanel
        systems={systems}
        tags={tags}
        {...listProps}
        isLoading={isLoading}
        isLoadingMore={isLoadingMore}
        variant={variant}
        {...(onRetry ? { onRetry } : {})}
      />
    </div>
  );
};

const meta = {
  title: 'Pages/Scenarios/一覧/Components/ScenarioListPanel',
  component: InteractivePanel,
  parameters: { layout: 'fullscreen', nextjs: { appDirectory: true } },
  decorators: [
    (Story, { parameters }) => (
      <NuqsTestingAdapter
        hasMemory
        searchParams={parameters.searchParams ?? ''}
      >
        <div style={{ background: 'var(--colors-bg-page)', padding: 24 }}>
          <AuthProvider initialUser={pageStoryUser}>
            <Story />
          </AuthProvider>
        </div>
      </NuqsTestingAdapter>
    ),
  ],
} satisfies Meta<typeof InteractivePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
/** 条件を指定済み。チェック・スライダーを復元し、「フィルターをクリア」を出す */
export const WithActiveFilters: Story = {
  name: '条件あり',
  parameters: { searchParams: '?systems=coc7,emo&tags=horror&minPlayer=2' },
};
/** 常設パネルを置けない幅。「絞り込み」ボタンからシートで開く */
export const Narrow: Story = { name: '狭い幅', args: { width: 680 } };
export const WithLoadMore: Story = {
  name: 'もっと見るあり',
  args: { paginated: true },
};
export const LoadingMore: Story = {
  name: '続きを読み込み中',
  args: { paginated: true, isLoadingMore: true },
};
export const Loading: Story = { name: '読み込み中', args: { isLoading: true } };
export const Empty: Story = { name: '空', args: { items: [] } };
export const SearchError: Story = {
  name: '検索エラー',
  args: { items: [], onRetry: () => {} },
};

export const QueryTooLong: Story = {
  name: '検索条件が多すぎる',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('combobox', { name: 'フリーワード検索' }),
    );
    await userEvent.paste('あ'.repeat(900));
    await userEvent.keyboard('{Enter}');
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      SEARCH_QUERY_TOO_LONG_MESSAGE,
    );
  },
};
export const CompactSearchError: Story = {
  name: '検索エラー（縮めた一覧）',
  args: { items: [], onRetry: () => {}, variant: 'compact', width: 330 },
};
/** 構文入りの検索欄と、名前から解決できなかったタグの通知 */
export const UnmatchedSearch: Story = {
  name: '一致しない検索',
  parameters: {
    searchParams: '?author=海&tags=horror&unmatched=tags%3A存在しないタグ',
  },
  args: { items: [] },
};
export const LongContent: Story = {
  name: '長い内容',
  args: {
    width: 360,
    items: [
      createScenario({
        name: 'これは長いシナリオ名が折り返されても検索結果から詳細ページへ進めることを確認する物語',
        description: '概要が長い場合も、カードから詳細へ移動できます。'.repeat(
          12,
        ),
        scenarioImageUrl: null,
        minPlayer: null,
        maxPlayer: null,
        minPlaytime: null,
        maxPlaytime: null,
      }),
    ],
  },
};
