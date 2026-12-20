import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';

import { scenarioFixture } from './fixtures';
import { ScenarioDetailActions } from './ScenarioDetailActions';

import { AuthPromptDialog } from '@/components/blocks/AuthPrompt';
import {
  AuthPromptContext,
  type AuthPromptRequest,
} from '@/components/blocks/AuthPrompt/authPromptContext';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/ScenarioDetailActions',
  component: ScenarioDetailActions,
  decorators: [
    (Story) => (
      <JotaiProvider>
        <SystemMessage />
        <Story />
      </JotaiProvider>
    ),
  ],
  args: {
    scenarioId: scenarioFixture.scenarioId,
    distributeUrl: scenarioFixture.distributeUrl,
    isLoggedIn: true,
    isFavorite: false,
    isPlayed: false,
    onSetFavorite: fn(async () => {}),
    onTogglePlayed: fn(async () => {}),
  },
  render: function InteractiveActions(args) {
    const [favoriteOverride, setFavoriteOverride] = useState<boolean>();
    const [playedToggled, setPlayedToggled] = useState(false);
    const [request, setRequest] = useState<AuthPromptRequest | null>(null);
    const closePrompt = () => setRequest(null);

    return (
      <AuthPromptContext value={setRequest}>
        <ScenarioDetailActions
          {...args}
          isFavorite={favoriteOverride ?? args.isFavorite}
          isPlayed={args.isPlayed !== playedToggled}
          onSetFavorite={async (nextValue) => {
            await args.onSetFavorite(nextValue);
            setFavoriteOverride(nextValue);
          }}
          onTogglePlayed={async () => {
            await args.onTogglePlayed();
            setPlayedToggled((toggled) => !toggled);
          }}
        />
        <AuthPromptDialog
          open={request !== null}
          request={request}
          onClose={closePrompt}
          onContinue={closePrompt}
        />
      </AuthPromptContext>
    );
  },
} satisfies Meta<typeof ScenarioDetailActions>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Favorited: Story = {
  name: 'お気に入り済み',
  args: { isFavorite: true },
};

export const Played: Story = {
  name: 'プレイ済み',
  args: { isPlayed: true },
};

export const Pending: Story = {
  name: '処理中',
  args: {
    onSetFavorite: fn(async () => {
      const responseDelayMs = 3000;
      await new Promise((resolve) => setTimeout(resolve, responseDelayMs));
    }),
  },
  play: async ({ canvasElement }) => {
    const favorite = within(canvasElement).getByRole('button', {
      name: 'お気に入り',
    });
    await userEvent.click(favorite);
    await expect(favorite).toHaveAttribute('aria-busy', 'true');
  },
};

export const Failure: Story = {
  name: '失敗',
  args: {
    onSetFavorite: fn(async () => {
      throw new Error('お気に入りの保存に失敗');
    }),
    onTogglePlayed: fn(async () => {
      throw new Error('プレイ済みの保存に失敗');
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'お気に入り' }));
    await userEvent.click(canvas.getByRole('button', { name: 'プレイ済み' }));
    await expect(
      await canvas.findByText('お気に入りを保存できませんでした'),
    ).toBeVisible();
  },
};

export const LoggedOut: Story = {
  name: '未ログイン',
  args: { isLoggedIn: false },
};

export const NoDistributeUrl: Story = {
  name: '配布 URL なし',
  args: { distributeUrl: null },
};
