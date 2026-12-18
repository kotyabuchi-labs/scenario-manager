import { PageStoryFrame } from '../../../../../.storybook/components/PageStoryFrame';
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

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';

type ScenarioDetailPagePreviewProps = ComponentProps<
  typeof ScenarioDetailPanelPreview
> & { isLoading?: boolean };

const ScenarioDetailPagePreview = ({
  isLoading,
  ...args
}: ScenarioDetailPagePreviewProps) => {
  const items = [
    { ...args.scenario, isFavorite: args.isFavorite },
    ...scenarios.slice(1),
  ];
  const listProps = useScenarioListFixture(items);

  return (
    <ScenarioShell
      list={
        <ScenarioListPanel
          {...listProps}
          {...(args.isLoggedIn ? {} : { categoryCounts: guestCategoryCounts })}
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
    (Story, { args }) => (
      <PageStoryFrame {...(args.isLoggedIn ? {} : { user: null })}>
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

export const Mobile: Story = { name: 'スマホ', globals: mobileGlobals };
export const MobileNoImage: Story = {
  name: '画像なし（スマホ）',
  ...NoImage,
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
export const MobilePlayed: Story = {
  name: 'プレイ済み（スマホ）',
  ...Played,
  globals: mobileGlobals,
};
