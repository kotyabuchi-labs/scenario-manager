import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { pageStoryUser } from '../../../../../../../.storybook/components/PageStoryFrame';
import { mockScenarioReviews } from '../../../../../../../.storybook/mocks/scenarioReviews';
import { ScenarioDetailPanel } from './ScenarioDetailPanel';
import {
  detailStoryArgs,
  detailStoryVariants,
  ScenarioDetailPanelPreview,
} from './ScenarioDetailPanelPreview';

import { AuthPromptDialog } from '@/components/blocks/AuthPrompt';
import { AuthPromptContext } from '@/components/blocks/AuthPrompt/authPromptContext';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { TwoPaneStateContext } from '@/components/blocks/TwoPaneLayout';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { AuthProvider } from '@/context';
import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { AuthPromptRequest } from '@/components/blocks/AuthPrompt/authPromptContext';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/ScenarioDetailPanel',
  component: ScenarioDetailPanel,
  tags: ['autodocs'],
  render: (args) => <ScenarioDetailPanelPreview {...args} />,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true },
  },
  decorators: [
    (Story, { args, parameters }) => (
      <TwoPaneStateContext
        value={{
          isDetailOpen: true,
          isListVisible: true,
          openedInApp: parameters.openedInApp === true,
        }}
      >
        <JotaiProvider>
          <AuthProvider initialUser={args.isLoggedIn ? pageStoryUser : null}>
            <SystemMessage />
            <Story />
          </AuthProvider>
        </JotaiProvider>
      </TwoPaneStateContext>
    ),
  ],
  globals: { viewport: { value: 'panelWide', isRotated: false } },
  args: detailStoryArgs,
  beforeEach: () => mockScenarioReviews(detailStoryArgs.reviewPage.reviews),
} satisfies Meta<typeof ScenarioDetailPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const NarrowPane: Story = {
  name: '狭いペイン',
  globals: { viewport: { value: 'panelNarrow', isRotated: false } },
};

export const OpenedInApp: Story = {
  name: 'アプリ内で開いた状態',
  parameters: { openedInApp: true },
};

/** 320px幅で目次と主要アクションを確認する。 */
export const MobilePage: Story = {
  name: 'ページ全体（スマホ）',
  parameters: {
    viewport: {
      options: {
        smallMobile: {
          name: 'Small mobile (320px)',
          styles: { width: '320px', height: '740px' },
          type: 'mobile',
        },
      },
    },
  },
  globals: { viewport: { value: 'smallMobile', isRotated: false } },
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
export const Played: Story = {
  name: 'プレイ済み',
  args: detailStoryVariants.played,
};

/** 未ログイン時にお気に入りを押すと認証案内を表示する。 */
export const LoggedOut: Story = {
  name: '未ログイン',
  args: detailStoryVariants.loggedOut,
  decorators: [
    (Story) => {
      const [request, setRequest] = useState<AuthPromptRequest | null>(null);
      return (
        <AuthPromptContext value={setRequest}>
          <Story />
          <AuthPromptDialog
            open={Boolean(request)}
            request={request}
            onClose={() => setRequest(null)}
            onContinue={() => setRequest(null)}
          />
        </AuthPromptContext>
      );
    },
  ],
};

export const Favorite: Story = {
  name: 'お気に入り済み',
  args: { isFavorite: true },
};

/** クリック直後の楽観表示と処理中の再操作防止を確認する。 */
export const FavoritePending: Story = {
  name: 'お気に入りの保存中',
  args: {
    onSetFavorite: async () => {
      const responseDelayMs = 3000;
      await new Promise((resolve) => setTimeout(resolve, responseDelayMs));
      return ok(undefined);
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'お気に入り' }));
    await expect(
      canvas.getByRole('button', { name: 'お気に入り' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

/** お気に入りを押すと通信失敗を再現し、元の状態への復帰と再試行を確認できる。 */
export const FavoriteFailure: Story = {
  name: 'お気に入りの保存失敗',
  args: {
    onSetFavorite: async () => {
      const responseDelayMs = 500;
      await new Promise((resolve) => setTimeout(resolve, responseDelayMs));
      return err({ message: 'お気に入りを保存できませんでした' });
    },
  },
};

export const PlayedEmpty: Story = {
  name: 'プレイ済み・空',
  args: {
    ...detailStoryVariants.noReviews,
    ...detailStoryVariants.noSessions,
    ...detailStoryVariants.played,
    videos: [],
  },
};

export const Minimal: Story = {
  name: '最小限',
  args: {
    ...detailStoryVariants.noReviews,
    ...detailStoryVariants.noSessions,
    scenario: {
      ...detailStoryVariants.noReviews.scenario,
      scenarioImageUrl: null,
      description: null,
      author: null,
      tags: [],
      distributeUrl: null,
    },
    videos: [],
  },
};

export const LongContent: Story = {
  name: '長い内容',
  ...NarrowPane,
  args: detailStoryVariants.longContent,
};

/** 改行機会のない英数字・URLを狭い画面で確認する。 */
export const LongUnbrokenContent: Story = {
  name: '空白のない長文',
  ...MobilePage,
  args: {
    scenario: {
      ...detailStoryArgs.scenario,
      name: 'ScenarioTitleWithoutSpaces'.repeat(6),
      author: 'AuthorNameWithoutSpaces'.repeat(5),
      description: `https://example.com/${'long-path-without-spaces'.repeat(10)}`,
    },
  },
};
