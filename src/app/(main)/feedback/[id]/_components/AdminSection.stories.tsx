import { expect, fn, mocked } from 'storybook/test';

import { mockFeedbackDetail } from '../../__mocks__/feedbackDetailMocks';
import { updateStatusAction } from '../../actions';
import { AdminSection } from './AdminSection';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/AdminSection',
  component: AdminSection,
  parameters: {
    layout: 'padded',
  },
  args: {
    feedback: mockFeedbackDetail,
    onOptimisticSave: fn(),
  },
} satisfies Meta<typeof AdminSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '未設定',
  args: {
    feedback: {
      ...mockFeedbackDetail,
      status: 'NEW',
      priority: null,
      adminNote: null,
    },
  },
};

export const WithSettings: Story = {
  name: '設定済み',
  args: {
    feedback: {
      ...mockFeedbackDetail,
      adminNote: '次のアップデートで対応予定です。',
    },
  },
};

export const SaveFailed: Story = {
  name: '保存失敗',
  beforeEach: () => {
    mocked(updateStatusAction).mockResolvedValue(
      err({ message: '管理者設定を保存できませんでした' }),
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('radio', { name: /^対応中$/ }));
    await userEvent.click(canvas.getByRole('radio', { name: /^未設定$/ }));
    await userEvent.click(canvas.getByRole('button', { name: /^保存$/ }));
    const result = await canvas.findByText('管理者設定を保存できませんでした');
    await expect(result).toHaveAttribute('aria-live', 'polite');
    await expect(
      canvas.getByRole('radio', { name: /^対応予定$/ }),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(canvas.getByRole('radio', { name: /^高$/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  },
};

export const SaveUnconfirmed: Story = {
  name: '保存の結果が分からない',
  beforeEach: () => {
    mocked(updateStatusAction).mockRejectedValue(
      new TypeError('Failed to fetch'),
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('radio', { name: /^対応中$/ }));
    await userEvent.click(canvas.getByRole('button', { name: /^保存$/ }));
    // 裏で送り直してから知らせる
    await canvas.findByText(
      'サーバーに接続できず、管理者設定を保存できたか確認できませんでした',
      {},
      { timeout: 10_000 },
    );
    await expect(
      canvas.getByRole('radio', { name: /^対応中$/ }),
    ).toHaveAttribute('aria-checked', 'true');
  },
};
