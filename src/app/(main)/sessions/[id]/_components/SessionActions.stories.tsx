import { expect, fn, within } from 'storybook/test';

import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../../.storybook/components/PageStoryFrame';
import { mockSession } from '../__mocks__/detailMocks';
import { SessionActions } from './SessionActions';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionActions',
  component: SessionActions,
  decorators: [
    (Story, context) => (
      <PageStoryFrame
        user={context.args.currentUserId === null ? null : pageStoryUser}
      >
        <Story />
      </PageStoryFrame>
    ),
  ],
  args: {
    session: mockSession,
    userRole: 'manager',
    currentUserId: mockSession.creator.userId,
    onEditCapacity: fn(),
  },
} satisfies Meta<typeof SessionActions>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Phase: Story = { name: '段階' };

/** GMが募集の締め切り確認を開いた状態。 */
export const CloseRecruiting: Story = {
  name: '募集の締め切り',
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: '募集を締め切る' }),
    );

    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
      'alertdialog',
      { name: '募集を締め切りますか？' },
    );
    await expect(dialog).toHaveAccessibleDescription(
      '締め切ると、新しい参加申請を受け付けなくなります。',
    );
  },
};

/** 募集中のセッションで、ログイン済みの閲覧者が参加申請を開く。 */
export const ParticipationRequest: Story = {
  name: '参加申請',
  args: {
    placement: 'card',
    userRole: 'guest',
    currentUserId: pageStoryUser.userId,
    session: {
      ...mockSession,
      keeper: null,
      scheduleDate: '2025-12-06T11:00:00+00:00',
      schedulePhase: 'CONFIRMED',
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: '参加申請' }),
    );

    const dialog = within(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: 'セッションに参加申請',
      }),
    );
    await expect(dialog.getByText('クトゥルフ神話TRPG')).toBeVisible();
    await expect(dialog.getByText(/12月6日（土）20:00〜/)).toBeVisible();
  },
};
