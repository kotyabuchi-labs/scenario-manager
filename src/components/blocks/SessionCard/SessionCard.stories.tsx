import { Clock, Users } from '@phosphor-icons/react/ssr';

import { SessionCard } from './SessionCard';
import { SessionCardMeta } from './SessionCardMeta';

import { ParticipantRoleBadge } from '@/components/blocks/ParticipantRoleBadge';
import { Avatar } from '@/components/elements/avatar';
import { styled } from '@/styled-system/jsx';

import type { Meta, StoryObj } from '@storybook/react';
import type { Route } from 'next';

const meta = {
  title: 'Blocks/SessionCard',
  component: SessionCard,
  tags: ['autodocs'],
  args: {
    title: '深海より還る声',
    heading: 'h3',
    href: '/sessions/01ARZ3NDEKTSV4RRFFQ69G5FAV' as Route,
    date: '2026-12-13',
    isNext: true,
    systemName: 'クトゥルフ神話TRPG',
    systemColor: 'oklch(0.674 0.103 245)',
    phase: 'PREPARATION',
    meta: (
      <>
        <ParticipantRoleBadge participant="host" />
        <ParticipantRoleBadge participant="KEEPER" />
        <SessionCardMeta icon={<Users />} screenReaderLabel="参加者">
          3 / 4人
        </SessionCardMeta>
        <SessionCardMeta icon={<Clock />}>20:00〜23:00</SessionCardMeta>
      </>
    ),
    action: '詳細を見る',
  },
} satisfies Meta<typeof SessionCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Session: Story = { name: 'セッション' };

export const Recruitment: Story = {
  name: '募集',
  args: {
    heading: 'h2',
    href: '/recruitments/01ARZ3NDEKTSV4RRFFQ69G5FAV' as Route,
    title: '月蝕の灯台守 新規PL募集',
    phase: 'RECRUITING',
    isNext: false,
    isBeginnerFriendly: true,
    description:
      '港町の失踪事件を調査します。初めての方にもルールを説明します。',
    meta: (
      <>
        <SessionCardMeta icon={<Avatar size="xs" initial="し" />}>
          GM しおり
        </SessionCardMeta>
        <SessionCardMeta icon={<Clock />}>3〜4時間</SessionCardMeta>
        <SessionCardMeta align="end">残り2席 / 4人</SessionCardMeta>
      </>
    ),
    action: undefined,
  },
};

export const Unscheduled: Story = {
  name: '日程未定',
  args: { date: null, isNext: false, action: 'スケジュールを提出' },
};

export const Stacked: Story = {
  name: '縦積みのプレビュー',
  args: {
    ...Recruitment.args,
    heading: 'h3',
    href: undefined,
    layout: 'stacked',
  },
  decorators: [
    (Story) => (
      <styled.div width="sidePanelWidth" maxWidth="full">
        <Story />
      </styled.div>
    ),
  ],
};

export const LongTitle: Story = {
  name: '長いタイトル',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
  args: {
    title:
      '失われた王国と月明かりの図書館で出会う人々の物語、第三章「冬至の夜に届いた十年越しの手紙」',
  },
};
