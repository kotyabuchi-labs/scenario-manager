import { fn, mocked } from 'storybook/test';

import { mockChannelGuilds } from '../../__mocks__/channelTemplateMocks';
import { listChannelGuildsAction } from '../../actions';
import { CreateChannelsDialog } from './CreateChannelsDialog';

import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/CreateChannelsDialog',
  component: CreateChannelsDialog,
  args: {
    sessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
    open: true,
    onOpenChange: fn(),
    finalFocus: () => null,
  },
} satisfies Meta<typeof CreateChannelsDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const smartphone = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };

export const Mobile: Story = { name: 'スマホ', globals: smartphone };

export const OnlyOneGuild: Story = {
  name: '作成できるサーバーが1つだけ',
  beforeEach: () => {
    mocked(listChannelGuildsAction).mockResolvedValue(
      ok({ ...mockChannelGuilds, guilds: mockChannelGuilds.guilds.slice(1) }),
    );
  },
};

/** 最初だけサーバーが無い。「再読み込み」を押すと並ぶ。 */
export const NoGuilds: Story = {
  name: 'サーバーが無い',
  beforeEach: () => {
    mocked(listChannelGuildsAction).mockResolvedValueOnce(
      ok({ ...mockChannelGuilds, guilds: [] }),
    );
  },
};

export const NoGuildsMobile: Story = {
  ...NoGuilds,
  name: 'サーバーが無い（スマホ）',
  globals: smartphone,
};

export const Unlinked: Story = {
  name: '自分がDiscordを連携していない',
  beforeEach: () => {
    mocked(listChannelGuildsAction).mockResolvedValue(
      ok({ status: 'unlinked' }),
    );
  },
};

export const Loading: Story = {
  name: '読み込み中',
  beforeEach: () => {
    mocked(listChannelGuildsAction).mockReturnValue(new Promise(() => {}));
  },
};

/** 1回だけ失敗する。「再試行」を押すと並ぶ。 */
export const LoadFailed: Story = {
  name: 'サーバーを取得できない',
  beforeEach: () => {
    mocked(listChannelGuildsAction).mockResolvedValueOnce(
      err({ message: 'サーバーを取得できませんでした' }),
    );
  },
};
