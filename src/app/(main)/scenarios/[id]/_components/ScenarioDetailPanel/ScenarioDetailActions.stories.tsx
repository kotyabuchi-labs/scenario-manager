import { useState } from 'react';
import { isNil } from 'ramda';
import { expect, fn, userEvent, within } from 'storybook/test';

import { scenarioFixture } from './fixtures';
import {
  ScenarioDetailActions,
  type ScenarioDetailActionsProps,
} from './ScenarioDetailActions';

import { AuthPromptDialog } from '@/components/blocks/AuthPrompt';
import {
  AuthPromptContext,
  type AuthPromptRequest,
} from '@/components/blocks/AuthPrompt/authPromptContext';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { err, ok } from '@/types/result';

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
    canEdit: false,
    isFavorite: false,
    isPlayed: false,
    onSetFavorite: fn<ScenarioDetailActionsProps['onSetFavorite']>(async () =>
      ok(undefined),
    ),
    onTogglePlayed: fn<ScenarioDetailActionsProps['onTogglePlayed']>(async () =>
      ok(undefined),
    ),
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
          isPlayed={
            isNil(args.isPlayed) ? null : args.isPlayed !== playedToggled
          }
          onSetFavorite={async (nextValue) => {
            const result = await args.onSetFavorite(nextValue);
            if (result.success) setFavoriteOverride(nextValue);
            return result;
          }}
          onTogglePlayed={async () => {
            const result = await args.onTogglePlayed();
            if (result.success) setPlayedToggled((toggled) => !toggled);
            return result;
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

export const Editable: Story = {
  name: '編集できる利用者',
  args: { canEdit: true },
};

export const Pending: Story = {
  name: '処理中',
  args: {
    onSetFavorite: fn<ScenarioDetailActionsProps['onSetFavorite']>(async () => {
      const responseDelayMs = 3000;
      await new Promise((resolve) => setTimeout(resolve, responseDelayMs));
      return ok(undefined);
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
    onSetFavorite: fn<ScenarioDetailActionsProps['onSetFavorite']>(async () =>
      err({ message: 'お気に入りを保存できませんでした' }),
    ),
    onTogglePlayed: fn<ScenarioDetailActionsProps['onTogglePlayed']>(async () =>
      err({ message: 'プレイ済みを保存できませんでした' }),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'お気に入り' }));
    await expect(
      await canvas.findByText('お気に入りを保存できませんでした'),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'プレイ済み' }));
    await expect(
      await canvas.findByText('プレイ済みを保存できませんでした'),
    ).toBeVisible();
  },
};

export const UnregisteredFailure: Story = {
  name: '失敗（未登録）',
  args: {
    onSetFavorite: fn<ScenarioDetailActionsProps['onSetFavorite']>(async () =>
      err({
        reason: 'unregistered',
        message:
          'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
      }),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'お気に入り' }));
    await expect(
      await canvas.findByText(
        'お気に入りを保存できませんでした。はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
      ),
    ).toBeVisible();
  },
};

export const UnregisteredFailureMobile: Story = {
  ...UnregisteredFailure,
  name: '失敗（未登録）（スマホ）',
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};

export const LoggedOut: Story = {
  name: '未ログイン',
  args: { isLoggedIn: false },
};

export const NoDistributeUrl: Story = {
  name: '配布 URL なし',
  args: { distributeUrl: null },
};

export const LoadFailed: Story = {
  name: '自分の記録の読み込みに失敗',
  args: { isFavorite: null, isPlayed: null },
};
