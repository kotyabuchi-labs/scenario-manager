import { useArgs } from 'storybook/preview-api';
import { expect, fn, mocked, within } from 'storybook/test';

import { rescheduleSessionAction } from '../actions';
import { RescheduleDialog } from './RescheduleDialog';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const upcomingBlock = {
  gameScheduleTimeBlockId: '01HDATE0000000000000000003',
  startAt: '2099-12-06T11:00:00Z',
  endAt: '2099-12-06T14:00:00Z',
};
const startedBlocks = [
  {
    gameScheduleTimeBlockId: '01HDATE0000000000000000001',
    startAt: '2026-11-29T11:00:00Z',
    endAt: '2026-11-29T14:00:00Z',
  },
  {
    gameScheduleTimeBlockId: '01HDATE0000000000000000002',
    startAt: '2026-12-06T11:00:00Z',
    endAt: '2026-12-06T14:00:00Z',
  },
];

const meta = {
  title: 'Pages/Sessions/詳細/Components/RescheduleDialog',
  component: RescheduleDialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions/story' } },
  },
  args: {
    sessionId: '01HSESSION0000000000000001',
    timeBlocks: [upcomingBlock],
    scheduleDate: upcomingBlock.startAt,
    open: true,
    onOpenChange: fn(),
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <RescheduleDialog
        {...args}
        onOpenChange={(details) => {
          args.onOpenChange(details);
          updateArgs(details);
        }}
      />
    );
  },
} satisfies Meta<typeof RescheduleDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'mobile1' } },
};

/** 開始時刻を過ぎた日程があるとき。実際に遊んだ日だけを残せる。 */
export const Started: Story = {
  name: '開始時刻を過ぎたあと',
  args: { timeBlocks: startedBlocks },
};

/** 何日かに分けて遊ぶセッションの途中。 */
export const PartlyPlayed: Story = {
  name: '途中まで遊んだあと',
  args: {
    timeBlocks: [
      ...startedBlocks,
      {
        ...upcomingBlock,
        startAt: '2099-12-13T11:00:00Z',
        endAt: '2099-12-13T14:00:00Z',
      },
    ],
  },
};

/** 途中まで遊んだあとの、スマホでの表示。 */
export const PartlyPlayedMobile: Story = {
  ...PartlyPlayed,
  name: '途中まで遊んだあと（スマホ）',
  globals: { viewport: { value: 'mobile1' } },
};

/** 応答を待っている間。閉じることも、もう一度送ることもできない。 */
export const Submitting: Story = {
  name: '送信中',
  beforeEach: () => {
    mocked(rescheduleSessionAction).mockReturnValueOnce(new Promise(() => {}));
  },
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await page.findByRole('button', { name: '再調整を始める' }),
    );
    await expect(
      await page.findByRole('button', { name: /再調整を始めています/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

const errorMessage = '日程の再調整を始められませんでした';

/** 失敗し、選んだ日程とメッセージを残してエラーを表示する。 */
export const SubmitFailed: Story = {
  name: '失敗',
  args: { timeBlocks: startedBlocks },
  beforeEach: () => {
    mocked(rescheduleSessionAction).mockResolvedValueOnce(
      err({ message: errorMessage }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    const dialog = within(
      await page.findByRole('dialog', { name: '日程の再調整' }),
    );
    const message = dialog.getByRole('textbox', {
      name: '参加者へのメッセージ',
    });
    await userEvent.click(dialog.getByText('11月29日（日）20:00〜23:00'));
    await userEvent.type(message, '人数が揃わなかったため');
    await userEvent.click(
      dialog.getByRole('button', { name: '再調整を始める' }),
    );
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      errorMessage,
    );
    await expect(
      dialog.getByRole('checkbox', { name: '11月29日（日）20:00〜23:00' }),
    ).toBeChecked();
    await expect(message).toHaveValue('人数が揃わなかったため');
  },
};
