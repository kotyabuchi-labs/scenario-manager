import { spyOn, userEvent, within } from 'storybook/test';

import { mockSession } from '../../__mocks__/detailMocks';
import { InviteCard } from './InviteCard';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/InviteCard',
  component: InviteCard,
  args: {
    sessionId: mockSession.gameSessionId,
    participants: mockSession.participants,
    organizerIds: [mockSession.creator.userId],
  },
} satisfies Meta<typeof InviteCard>;

export default meta;
type Story = StoryObj<typeof meta>;

const copyUrl = async (canvasElement: HTMLElement) => {
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: 'URLをコピー' }),
  );
};

export const Default: Story = { name: '既定' };

export const Copied: Story = {
  name: 'コピーした',
  beforeEach: () => {
    spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  },
  play: ({ canvasElement }) => copyUrl(canvasElement),
};

export const CopyFailed: Story = {
  name: 'コピーできなかった',
  beforeEach: () => {
    spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
      new DOMException('許可されていません', 'NotAllowedError'),
    );
  },
  play: ({ canvasElement }) => copyUrl(canvasElement),
};
