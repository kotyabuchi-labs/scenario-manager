import { expect, fn, within } from 'storybook/test';

import { ApplicationCard } from './ApplicationCard';

import type { Meta, StoryObj } from '@storybook/react';
import type { ApplicationWithUser } from '../interface';

const baseApplication: ApplicationWithUser = {
  sessionId: '01HSESSION0000000000000001',
  userId: '01HUSER0000000000000000001',
  participantType: 'PLAYER',
  participantStatus: 'PENDING',
  applicationMessage: null,
  appliedAt: '2026-02-10T12:00:00Z',
  approvedAt: null,
  user: {
    userId: '01HUSER0000000000000000001',
    userName: 'testuser01',
    nickname: 'テストユーザー01',
    image: null,
    bio: null,
  },
};

const meta = {
  title: 'Pages/Sessions/参加申請管理/Components/ApplicationCard',
  component: ApplicationCard,
  tags: ['autodocs'],
  args: {
    sessionId: '01HSESSION0000000000000001',
    canReview: true,
    keeper: null,
    onStatusChange: fn(),
    onSucceeded: fn(),
  },
} satisfies Meta<typeof ApplicationCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Pending: Story = {
  name: 'Pending（承認待ち）',
  args: {
    application: {
      ...baseApplication,
      participantStatus: 'PENDING',
    },
  },
};

export const RejectConfirmation: Story = {
  name: '拒否の確認',
  args: Pending.args,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'テストユーザー01の申請を拒否する' }),
    );
    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
      'alertdialog',
      { name: 'テストユーザー01さんの申請を拒否しますか？' },
    );
    await expect(dialog).toBeVisible();
  },
};

export const KeeperReplaceConfirmation: Story = {
  name: 'GM の交代の確認',
  args: {
    application: { ...baseApplication, participantType: 'KEEPER' },
    keeper: {
      userId: '01HKEEPER00000000000000001',
      userName: 'gm-taro',
      nickname: 'GM太郎',
    },
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'テストユーザー01の申請を承認する' }),
    );
    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
      'alertdialog',
      { name: 'GMが入れ替わります' },
    );
    await expect(dialog).toBeVisible();
  },
};

export const Confirmed: Story = {
  name: 'Confirmed（承認済み）',
  args: {
    application: {
      ...baseApplication,
      userId: '01HUSER0000000000000000002',
      participantStatus: 'CONFIRMED',
      approvedAt: '2026-02-11T09:00:00Z',
      user: {
        userId: '01HUSER0000000000000000002',
        userName: 'approveduser',
        nickname: '承認済みユーザー',
        image: null,
        bio: null,
      },
    },
    optimisticStatus: 'CONFIRMED',
  },
};

export const WithMessage: Story = {
  name: 'WithMessage（申請メッセージ付き）',
  args: {
    application: {
      ...baseApplication,
      userId: '01HUSER0000000000000000003',
      participantStatus: 'PENDING',
      applicationMessage:
        'クトゥルフ神話TRPGは初めてですが、ぜひ参加させてください！ホラーシナリオが好きで、雰囲気を大切にロールプレイします。',
      user: {
        userId: '01HUSER0000000000000000003',
        userName: 'newcomer',
        nickname: '新参者',
        image: null,
        bio: null,
      },
    },
  },
};

export const PlayerSeatFull: Story = {
  name: 'PlayerSeatFull（プレイヤーの席が埋まっている）',
  args: {
    application: {
      ...baseApplication,
      applicationMessage: '初めてですが、よろしくお願いします。',
    },
    isPlayerSeatFull: true,
  },
};

export const Spectator: Story = {
  name: 'Spectator（観戦の申請。席が埋まっていても承認できる）',
  args: {
    application: {
      ...baseApplication,
      participantType: 'SPECTATOR',
      applicationMessage: '見学させてください。',
    },
    isPlayerSeatFull: true,
  },
};

export const ReviewClosed: Story = {
  name: '承認待ち（完了・中止のセッション）',
  args: { ...Pending.args, canReview: false },
};
