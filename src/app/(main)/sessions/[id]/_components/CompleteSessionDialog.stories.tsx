import { useArgs } from 'storybook/preview-api';
import { expect, fn, waitFor, within } from 'storybook/test';

import { CompleteSessionDialog } from './CompleteSessionDialog';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/CompleteSessionDialog',
  component: CompleteSessionDialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  args: {
    sessionId: '01HSESSION0000000000000001',
    expectedUpdatedAt: '2026-01-15T10:00:00.000Z',
    scenarioName: '深淵の迷宮',
    canReview: true,
    system: {
      name: 'クトゥルフ神話TRPG',
      color: 'oklch(0.674 0.103 245)',
    },
    scheduleLabel: '2026年3月15日',
    open: true,
    onOpenChange: fn(),
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <CompleteSessionDialog
        {...args}
        onOpenChange={(details) => {
          args.onOpenChange(details);
          updateArgs({ open: details.open });
        }}
      />
    );
  },
} satisfies Meta<typeof CompleteSessionDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * デフォルト表示。シナリオ情報カード + チェックリスト + GMメモフォーム。
 */
export const Default: Story = {
  name: '既定',
  play: async ({ canvasElement }) => {
    const dialog = within(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: 'セッションを完了にしますか？',
      }),
    );
    const note = dialog.getByRole('textbox', { name: /GMメモ/ });
    await waitFor(() => expect(note).toHaveFocus());
  },
};

/**
 * 日程未定の場合。scheduleLabel に「日程未定」が表示される。
 */
export const WithoutSchedule: Story = {
  name: '日程なし',
  args: {
    scenarioName: '星の彼方の冒険',
    system: {
      name: 'ソード・ワールド2.5',
      color: 'oklch(0.674 0.103 65)',
    },
    scheduleLabel: '日程未定',
  },
};

/**
 * 完了後のチェックマークと次の操作を表示する。
 */
export const SuccessView: Story = {
  name: '完了の表示',
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    const confirmation = within(
      await body.findByRole('dialog', { name: 'セッションを完了にしますか？' }),
    );
    await userEvent.click(
      confirmation.getByRole('button', { name: '完了する' }),
    );

    const result = within(await body.findByRole('dialog', { name: '完了' }));
    await waitFor(() =>
      expect(result.getByRole('button', { name: '閉じる' })).toHaveFocus(),
    );
    await expect(
      result.getByRole('link', { name: 'レビューを書く' }),
    ).toHaveAttribute(
      'href',
      '/sessions/history/01HSESSION0000000000000001#session-review',
    );
  },
};
