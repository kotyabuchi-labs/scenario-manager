import { useArgs } from 'storybook/preview-api';
import { expect, fn, mocked, within } from 'storybook/test';

import { applyToSessionAction } from '../actions';
import { ParticipationRequestDialog } from './ParticipationRequestDialog';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/ParticipationRequestDialog',
  component: ParticipationRequestDialog,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
  args: {
    sessionId: '01HSESSION0000000000000001',
    scenarioName: '深海より還る声',
    system: {
      name: 'クトゥルフ神話TRPG',
      color: 'oklch(0.674 0.103 245)',
    },
    hasKeeper: false,
    participantCount: 2,
    scheduleLabel: '12月6日（土）20:00〜',
    open: true,
    onOpenChange: fn(),
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();
    return (
      <ParticipationRequestDialog
        {...args}
        onOpenChange={(details) => {
          args.onOpenChange(details);
          updateArgs(details);
        }}
      />
    );
  },
} satisfies Meta<typeof ParticipationRequestDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** GM を募集しており、参加枠が3つ表示される。 */
export const Default: Story = { name: '既定' };

/** GM が決定済みで、プレイヤーと観戦者を選べる。 */
export const WithKeeper: Story = {
  name: 'GMあり',
  args: { hasKeeper: true, participantCount: 3 },
};

export const WithoutScenario: Story = {
  name: 'シナリオなし',
  args: {
    scenarioName: undefined,
    system: undefined,
    participantCount: 0,
    scheduleLabel: 'メンバー決定後に調整',
  },
};

export const ScheduleAdjusting: Story = {
  name: '日程調整中',
  args: { scheduleLabel: '日程調整中' },
};

export const Closed: Story = {
  name: '閉じた状態',
  args: { open: false },
};

const errorMessage = '参加を申請できませんでした。';

export const SubmitFailed: Story = {
  name: '送信失敗',
  beforeEach: () => {
    mocked(applyToSessionAction).mockResolvedValueOnce(
      err({ message: errorMessage }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const dialog = within(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: 'セッションに参加申請',
      }),
    );

    await userEvent.click(dialog.getByRole('button', { name: '申請を送る' }));
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      errorMessage,
    );
  },
};
