import { type ComponentProps, useState } from 'react';
import { mocked } from 'storybook/test';

import { PageStoryFrame } from '../../../../../.storybook/components/PageStoryFrame';
import { RetryRecovers } from '../../../../../.storybook/components/RetryRecovers';
import { waitForMockRetry } from '../../../../../.storybook/mocks/actionDelay';
import { mockScenarioReviews } from '../../../../../.storybook/mocks/scenarioReviews';
import { ScenarioListPanel } from '../_components/ScenarioListPanel';
import {
  guestCategoryCounts,
  scenarios,
  systems,
  tags,
} from '../_components/ScenarioListPanel/fixtures';
import { useScenarioListFixture } from '../_components/ScenarioListPanel/useScenarioListFixture';
import { ScenarioShell } from '../_components/ScenarioShell';
import {
  detailStoryArgs,
  detailStoryVariants,
  ScenarioDetailPanelPreview,
} from './_components/ScenarioDetailPanel/ScenarioDetailPanelPreview';
import { ScenarioDetailSkeleton } from './_components/ScenarioDetailSkeleton';
import { createVideoAction, deleteVideoAction } from './actions';

import type { Meta, StoryObj } from '@storybook/react';

type ScenarioDetailPagePreviewProps = ComponentProps<
  typeof ScenarioDetailPanelPreview
> & {
  isLoading?: boolean;
  /** 縮めた一覧に続きがある（「もっと見る」を出す） */
  hasMoreList?: boolean;
  /**
   * 縮めた一覧の取得に失敗した状態で開き、「再試行」で一覧を出す。
   * initial は最初の取得、changed は条件を変えた取得（直前の行を残す）
   */
  listFetchError?: 'initial' | 'changed';
  /** 縮めた一覧に合うシナリオが無い */
  isListEmpty?: boolean;
};

const ScenarioDetailPagePreview = ({
  isLoading,
  hasMoreList = false,
  listFetchError,
  isListEmpty = false,
  ...args
}: ScenarioDetailPagePreviewProps) => {
  const items = isListEmpty
    ? []
    : [
        { ...args.scenario, isFavorite: args.isFavorite ?? false },
        ...scenarios.slice(1),
      ];
  const listProps = useScenarioListFixture(items, hasMoreList);
  const [isListFailed, setIsListFailed] = useState(Boolean(listFetchError));
  const [isListRetrying, setIsListRetrying] = useState(false);
  const handleListRetry = async () => {
    setIsListRetrying(true);
    await waitForMockRetry();
    setIsListFailed(false);
  };

  return (
    <ScenarioShell
      list={
        <ScenarioListPanel
          {...listProps}
          {...(args.isLoggedIn ? {} : { categoryCounts: guestCategoryCounts })}
          {...(isListFailed
            ? {
                // 実画面は初回の取得に失敗すると一覧・件数・続きが無い
                ...(listFetchError === 'initial'
                  ? { scenarios: [], totalCount: 0 }
                  : {}),
                hasMore: false,
                onRetry: handleListRetry,
                isRetrying: isListRetrying,
              }
            : {})}
          systems={systems}
          tags={tags}
          variant="compact"
          selectedScenarioId={args.scenario.scenarioId}
        />
      }
    >
      {isLoading ? (
        <ScenarioDetailSkeleton />
      ) : (
        <ScenarioDetailPanelPreview {...args} />
      )}
    </ScenarioShell>
  );
};

const meta = {
  title: 'Pages/Scenarios/詳細',
  component: ScenarioDetailPagePreview,
  args: detailStoryArgs,
  beforeEach: () => mockScenarioReviews(detailStoryArgs.reviewPage.reviews),
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: {
        pathname: `/scenarios/${detailStoryArgs.scenario.scenarioId}`,
      },
    },
  },
  decorators: [
    (Story, { args, parameters }) => (
      <PageStoryFrame
        searchParams={parameters.searchParams ?? ''}
        {...(args.isLoggedIn ? {} : { user: null })}
      >
        <Story />
      </PageStoryFrame>
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof ScenarioDetailPagePreview>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobileGlobals = {
  viewport: { value: 'smartphone390', isRotated: false },
};

export const Default: Story = { name: '既定' };
export const Loading: Story = { name: '読み込み中', args: { isLoading: true } };
export const MobileLoading: Story = {
  name: '読み込み中（スマホ）',
  ...Loading,
  globals: mobileGlobals,
};
export const NoImage: Story = {
  name: '画像なし',
  args: detailStoryVariants.noImage,
};
export const Editable: Story = {
  name: '編集できる利用者',
  args: detailStoryVariants.editable,
};
export const NoReviews: Story = {
  name: 'レビューなし',
  args: detailStoryVariants.noReviews,
};
export const NoSessions: Story = {
  name: 'セッションなし',
  args: detailStoryVariants.noSessions,
};
export const LongContent: Story = {
  name: '長い内容',
  args: detailStoryVariants.longContent,
};
export const LoggedOut: Story = {
  name: '未ログイン',
  args: detailStoryVariants.loggedOut,
};
/** シナリオのほかは、どれも読み込めなかった状態 */
export const SectionsLoadFailed: Story = {
  name: '節の読み込みに失敗',
  args: detailStoryVariants.loadFailed,
  render: (args) => (
    <RetryRecovers
      failed={<ScenarioDetailPagePreview {...args} />}
      recovered={<ScenarioDetailPagePreview {...detailStoryArgs} />}
    />
  ),
};
/** プレイ動画の登録と削除の応答を受け取れず、結果が分からないままになる */
export const VideoResultUnknown: Story = {
  name: '動画の登録・削除の結果が分からない',
  beforeEach: () => {
    const disconnected = new Error('通信が切れました');
    mocked(createVideoAction).mockRejectedValue(disconnected);
    mocked(deleteVideoAction).mockRejectedValue(disconnected);
  },
};
export const NoSessionsLoggedOut: Story = {
  name: '未ログインでセッションなし',
  args: { ...detailStoryVariants.loggedOut, ...detailStoryVariants.noSessions },
};
export const Played: Story = {
  name: 'プレイ済み',
  args: detailStoryVariants.played,
};
// 右の列が入らず、目次をボタンにたたむ幅。
export const WithoutAside: Story = {
  name: '右の列なし',
  parameters: {
    viewport: {
      options: {
        desktop1360: {
          name: 'PC 1360 × 900',
          styles: { width: '1360px', height: '900px' },
          type: 'desktop',
        },
      },
    },
  },
  globals: { viewport: { value: 'desktop1360', isRotated: false } },
};

/** 縮めた一覧に続きがある（「もっと見る」で続きを出す） */
export const CompactListHasMore: Story = {
  name: '縮めた一覧の続きあり',
  args: { hasMoreList: true },
};
/** 縮めた一覧の取得に失敗した（「再試行」で一覧が出る） */
export const CompactListFetchFailed: Story = {
  name: '縮めた一覧の取得に失敗',
  args: { listFetchError: 'initial' },
};
/** 条件を変えた取得に失敗した（直前の行を残し、見えている範囲の下端で知らせる） */
export const CompactListRefetchFailed: Story = {
  name: '縮めた一覧の条件を変えた取得に失敗',
  args: { listFetchError: 'changed' },
};
/** 未ログインで個人の分類を URL で指定した、空の縮めた一覧（ログインを案内する） */
export const CompactListGuestPersonalCategory: Story = {
  name: '未ログインで個人の分類（縮めた一覧）',
  args: { ...detailStoryVariants.loggedOut, isListEmpty: true },
  parameters: { searchParams: '?is=fav' },
};

export const Mobile: Story = { name: 'スマホ', globals: mobileGlobals };
export const MobileNoImage: Story = {
  name: '画像なし（スマホ）',
  ...NoImage,
  globals: mobileGlobals,
};
export const MobileEditable: Story = {
  ...Editable,
  name: '編集できる利用者（スマホ）',
  globals: mobileGlobals,
};
export const MobileNoReviews: Story = {
  name: 'レビューなし（スマホ）',
  ...NoReviews,
  globals: mobileGlobals,
};
export const MobileNoSessions: Story = {
  name: 'セッションなし（スマホ）',
  ...NoSessions,
  globals: mobileGlobals,
};
export const MobileLongContent: Story = {
  name: '長い内容（スマホ）',
  ...LongContent,
  globals: mobileGlobals,
};
export const MobileLoggedOut: Story = {
  name: '未ログイン（スマホ）',
  ...LoggedOut,
  globals: mobileGlobals,
};
export const MobileSectionsLoadFailed: Story = {
  ...SectionsLoadFailed,
  name: '節の読み込みに失敗（スマホ）',
  globals: mobileGlobals,
};
export const MobileNoSessionsLoggedOut: Story = {
  name: '未ログインでセッションなし（スマホ）',
  ...NoSessionsLoggedOut,
  globals: mobileGlobals,
};
export const MobilePlayed: Story = {
  name: 'プレイ済み（スマホ）',
  ...Played,
  globals: mobileGlobals,
};
