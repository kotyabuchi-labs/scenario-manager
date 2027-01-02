import { fn, mocked } from 'storybook/test';

import { mockChannelGuilds } from '../../__mocks__/channelTemplateMocks';
import {
  checkBotPermissionsAction,
  listChannelGuildsAction,
} from '../../actions';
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
    onClosed: fn(),
    onSelectionChange: fn(),
    onCreate: fn(),
    missing: undefined,
    onBack: fn(),
    onProceed: fn(),
    waitingFor: undefined,
    failure: undefined,
    finalFocus: () => null,
  },
} satisfies Meta<typeof CreateChannelsDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const smartphone = { viewport: { value: 'smartphone390', isRotated: false } };

/** 作成できるサーバーを1つにして、選んだ状態で開く */
const offerOneGuild = () => {
  mocked(listChannelGuildsAction).mockResolvedValue(
    ok({ ...mockChannelGuilds, guilds: mockChannelGuilds.guilds.slice(1) }),
  );
};

export const Default: Story = { name: '既定' };

export const Mobile: Story = { name: 'スマホ', globals: smartphone };

export const OnlyOneGuild: Story = {
  name: '作成できるサーバーが1つだけ',
  beforeEach: () => offerOneGuild(),
};

export const Checking: Story = {
  name: 'Botの権限を確認中',
  beforeEach: () => {
    offerOneGuild();
    mocked(checkBotPermissionsAction).mockReturnValue(new Promise(() => {}));
  },
};

/** ほかのタブから戻るたびに、足りない権限が1つずつ減る。 */
export const MissingPermissions: Story = {
  name: 'Botの権限が足りない',
  beforeEach: () => {
    offerOneGuild();
    const { botInvite } = mockChannelGuilds;
    for (const missing of [['ロールの管理', '接続'], ['接続']]) {
      mocked(checkBotPermissionsAction).mockResolvedValueOnce(
        ok({ missing, botInvite }),
      );
    }
  },
};

export const MissingPermissionsMobile: Story = {
  ...MissingPermissions,
  name: 'Botの権限が足りない（スマホ）',
  globals: smartphone,
};

export const Creating: Story = {
  ...OnlyOneGuild,
  name: '作成中',
  args: { waitingFor: 'creation' },
};

export const CheckingMembers: Story = {
  ...OnlyOneGuild,
  name: '参加者を確認中',
  args: { waitingFor: 'members' },
};

export const Missing: Story = {
  name: '入れない人がいる',
  args: {
    missing: {
      guild: { guildId: '900', guildName: '週末TRPG部' },
      notInGuild: ['ミナト', 'しおり'],
      notLinked: ['灯台守'],
    },
  },
};

export const MissingMobile: Story = {
  ...Missing,
  name: '入れない人がいる（スマホ）',
  globals: smartphone,
};

export const CreationFailed: Story = {
  ...OnlyOneGuild,
  name: '作成できない',
  args: { failure: { message: 'チャンネルを作成できませんでした' } },
};

export const RejectedByPermissions: Story = {
  ...OnlyOneGuild,
  name: 'Botの権限が足りずに作成できない',
  args: {
    failure: {
      message: 'Botの権限が足りず、チャンネルを作成できませんでした',
      rejection: {
        guildId: '900000000000000002',
        botPermissions: {
          missing: ['ロールの管理', '接続'],
          botInvite: mockChannelGuilds.botInvite,
        },
        rejectedAt: Number.MAX_SAFE_INTEGER,
      },
    },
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
