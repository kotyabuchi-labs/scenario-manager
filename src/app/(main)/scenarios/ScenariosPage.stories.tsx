import { useState } from 'react';

import { PageStoryFrame } from '../../../../.storybook/components/PageStoryFrame';
import { waitForMockRetry } from '../../../../.storybook/mocks/actionDelay';
import { ScenarioListPanel } from './_components/ScenarioListPanel';
import {
  guestCategoryCounts,
  scenarios,
  systems,
  tags,
} from './_components/ScenarioListPanel/fixtures';
import { useScenarioListFixture } from './_components/ScenarioListPanel/useScenarioListFixture';
import { ScenarioShell } from './_components/ScenarioShell';

import type { Meta, StoryObj } from '@storybook/react';
import type { ScenarioCategoryCounts, ScenarioListItem } from './interface';

const ScenariosPagePreview = ({
  items = scenarios,
  isLoading = false,
  categoryCounts,
  fetchError,
}: {
  items?: ScenarioListItem[];
  isLoading?: boolean;
  categoryCounts?: ScenarioCategoryCounts;
  /**
   * 取得に失敗した状態で開き、「再試行」で一覧を出す。
   * initial は最初の取得、changed は条件や並び順を変えた取得（直前のカードを残す）、
   * favorite はお気に入りの状態だけ（カードにハートを出さない）
   */
  fetchError?: 'initial' | 'changed' | 'favorite';
}) => {
  // 実際の画面は20件ずつ読み込むので、続きがある状態（「もっと見る」あり）で見せる
  const listProps = useScenarioListFixture(items, true);
  const [isFailed, setIsFailed] = useState(Boolean(fetchError));
  const [isRetrying, setIsRetrying] = useState(false);
  const handleRetry = async () => {
    setIsRetrying(true);
    await waitForMockRetry();
    setIsFailed(false);
  };
  return (
    <ScenarioShell
      list={
        <ScenarioListPanel
          systems={systems}
          tags={tags}
          {...listProps}
          {...(categoryCounts ? { categoryCounts } : {})}
          {...(isFailed
            ? {
                // 実画面は初回の取得に失敗すると一覧・件数・続きが無い
                ...(fetchError === 'initial'
                  ? { scenarios: [], totalCount: 0 }
                  : {}),
                ...(fetchError === 'favorite'
                  ? {
                      scenarios: listProps.scenarios.map((scenario) => ({
                        ...scenario,
                        isFavorite: null,
                      })),
                      isFavoriteUnknown: true,
                    }
                  : { hasMore: false }),
                onRetry: handleRetry,
                isRetrying,
              }
            : {})}
          isLoading={isLoading}
        />
      }
    />
  );
};

const meta = {
  title: 'Pages/Scenarios/一覧',
  component: ScenariosPagePreview,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/scenarios' } },
  },
  decorators: [
    (Story, { parameters }) => (
      <PageStoryFrame
        searchParams={parameters.searchParams ?? ''}
        {...(parameters.isGuest === true ? { user: null } : {})}
      >
        <Story />
      </PageStoryFrame>
    ),
  ],
  // PC の広い幅では左に常設の絞り込みパネル、狭い幅では「絞り込み」ボタン（シート）になる
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof ScenariosPagePreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '既定' };
/** 条件を指定済み（チェック・スライダーの復元と「フィルターをクリア」） */
export const WithActiveFilters: Story = {
  name: '条件あり',
  parameters: {
    searchParams: '?systems=coc7,coc6&minPlayer=2&maxPlayer=4',
  },
};
export const Empty: Story = { name: '空', args: { items: [] } };
export const Loading: Story = { name: '読み込み中', args: { isLoading: true } };
/** 取得に失敗した状態（「再試行」で一覧が出る） */
export const FetchFailed: Story = {
  name: '取得に失敗',
  args: { fetchError: 'initial' },
};
/** 条件や並び順を変えた取得に失敗した状態（直前のカードを残し、見えている範囲の下端で知らせる） */
export const RefetchFailed: Story = {
  name: '条件を変えた取得に失敗',
  args: { fetchError: 'changed' },
};
export const MobileRefetchFailed: Story = {
  ...RefetchFailed,
  name: '条件を変えた取得に失敗（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
/** お気に入りの状態だけを確認できなかった状態（ハートを出さずに知らせ、「再試行」で戻る） */
export const FavoriteUnknown: Story = {
  name: 'お気に入りを確認できない',
  args: { fetchError: 'favorite' },
};
export const MobileFavoriteUnknown: Story = {
  ...FavoriteUnknown,
  name: 'お気に入りを確認できない（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
/** 未ログイン: 個人の分類は件数が無く、選ぶとログインを案内する */
export const LoggedOut: Story = {
  name: '未ログイン',
  args: { categoryCounts: guestCategoryCounts },
  parameters: { isGuest: true },
};
/** 未ログインで個人の分類を URL で指定した空の一覧（ログインを案内する） */
export const LoggedOutPersonalCategory: Story = {
  name: '未ログインで個人の分類',
  args: { items: [], categoryCounts: guestCategoryCounts },
  parameters: { isGuest: true, searchParams: '?is=fav' },
};
/** スマホ幅: 絞り込みは見出し行の「絞り込み」ボタンからシートで開く */
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const MobileLoggedOut: Story = {
  ...LoggedOut,
  name: '未ログイン（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
