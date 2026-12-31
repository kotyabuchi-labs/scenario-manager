import { fn } from 'storybook/test';

import { NotificationRow } from './NotificationRow';

import {
  notificationExamples,
  notificationNow,
} from '@/app/(main)/notifications/__mocks__/notificationMocks';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/NotificationRow',
  component: NotificationRow,
  parameters: {
    layout: 'padded',
    nextjs: { appDirectory: true },
  },
  args: {
    onOpen: fn(),
    notification: notificationExamples.applicationReceived,
    now: notificationNow,
  },
  decorators: [
    (Story) => (
      // 行は li なので、一覧の ul に入れて描く
      <ul>
        <Story />
      </ul>
    ),
  ],
  tags: ['autodocs'],
} satisfies Meta<typeof NotificationRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SessionInvited: Story = {
  name: '招待された',
  args: { notification: notificationExamples.sessionInvited },
};

export const ApplicationReceived: Story = { name: '参加申請が届いた' };

export const ApplicationApproved: Story = {
  name: '参加が承認された',
  args: { notification: notificationExamples.applicationApproved },
};

export const ApplicationRejected: Story = {
  name: '申請が見送られた',
  args: { notification: notificationExamples.applicationRejected },
};

export const ApplicationRejectedUnviewable: Story = {
  name: '申請が見送られた（見られないセッション・理由なし）',
  args: { notification: notificationExamples.applicationRejectedUnviewable },
};

export const ParticipantAdded: Story = {
  name: '参加者に追加された',
  args: { notification: notificationExamples.participantAdded },
};

export const ParticipantWithdrawn: Story = {
  name: '参加者が辞退した',
  args: { notification: notificationExamples.participantWithdrawn },
};

export const ParticipantRemoved: Story = {
  name: '参加者から外された',
  args: { notification: notificationExamples.participantRemoved },
};

export const ParticipantRemovedWithoutMessage: Story = {
  name: '参加者から外された（メッセージなし）',
  args: {
    notification: {
      ...notificationExamples.participantRemoved,
      organizer_message: null,
    },
  },
};

export const KeeperReplaced: Story = {
  name: 'GM が交代した',
  args: { notification: notificationExamples.keeperReplaced },
};

export const ParticipantRemovedUnviewable: Story = {
  name: '参加者から外された（見られないセッション）',
  args: { notification: notificationExamples.participantRemovedUnviewable },
};

export const ParticipantRemovedLinkOnly: Story = {
  name: '参加者から外された（URLを知っている人だけのセッション）',
  args: { notification: notificationExamples.participantRemovedLinkOnly },
};

export const KeeperReplacedUnviewable: Story = {
  name: 'GM が交代した（見られないセッション）',
  args: { notification: notificationExamples.keeperReplacedUnviewable },
};

export const ScheduleRequestedOnApproval: Story = {
  name: 'スケジュールの提出の依頼',
  args: { notification: notificationExamples.scheduleRequestedOnApproval },
};

export const ScheduleRequestedOnReschedule: Story = {
  name: '日程の再調整が始まった',
  args: { notification: notificationExamples.scheduleRequestedOnReschedule },
};

export const ScheduleRequestedOnRescheduleWithoutMessage: Story = {
  name: '日程の再調整が始まった（メッセージなし）',
  args: {
    notification: {
      ...notificationExamples.scheduleRequestedOnReschedule,
      organizer_message: null,
    },
  },
};

export const DateConfirmed: Story = {
  name: '日程が決まった',
  args: { notification: notificationExamples.dateConfirmed },
};

export const ScenarioDecided: Story = {
  name: 'シナリオが決まった',
  args: { notification: notificationExamples.scenarioDecided },
};

export const VideoRegistered: Story = {
  name: 'プレイ動画が登録された',
  args: { notification: notificationExamples.videoRegistered },
};

export const SessionCancelled: Story = {
  name: '中止になった',
  args: { notification: notificationExamples.sessionCancelled },
};

export const CharacterSheetRequested: Story = {
  name: 'キャラシの登録の依頼',
  args: { notification: notificationExamples.characterSheetRequested },
};

export const ActorDeleted: Story = {
  name: '申請した人が退会した',
  args: { notification: notificationExamples.actorDeleted },
};

export const FeedbackStatusChanged: Story = {
  name: 'フィードバックの状態が変わった',
  args: { notification: notificationExamples.feedbackStatusChanged },
};

export const FeedbackComment: Story = {
  name: '運営がコメントした',
  args: { notification: notificationExamples.feedbackComment },
};

export const Read: Story = {
  name: '既読',
  args: {
    notification: {
      ...notificationExamples.applicationApproved,
      is_read: true,
    },
  },
};

/** ヘッダーのベルのパネルで使う詰めた形。本文は2行で切る。 */
export const Compact: Story = {
  name: 'パネル用の詰めた形',
  args: { density: 'compact' },
  decorators: [
    (Story) => (
      <div style={{ width: '400px' }}>
        <Story />
      </div>
    ),
  ],
};
