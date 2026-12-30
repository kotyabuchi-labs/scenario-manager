import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';

import {
  RecruitmentApplyCard,
  type RecruitmentApplyCardProps,
} from './RecruitmentApplyCard';

import { AuthPromptDialog } from '@/components/blocks/AuthPrompt/AuthPromptDialog';
import { AuthPromptContext } from '@/components/blocks/AuthPrompt/authPromptContext';
import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { AuthPromptRequest } from '@/components/blocks/AuthPrompt/authPromptContext';

const meta = {
  title: 'Pages/Recruitments/詳細/Components/RecruitmentApplyCard',
  component: RecruitmentApplyCard,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
  args: {
    sessionId: '01HSESSION0000000000000001',
    sessionPhase: 'RECRUITING',
    hasKeeper: true,
    isLoggedIn: true,
    participantStatus: null,
    onApply: fn<RecruitmentApplyCardProps['onApply']>(async () =>
      ok(undefined),
    ),
    onCancel: fn<RecruitmentApplyCardProps['onCancel']>(async () =>
      ok(undefined),
    ),
  },
} satisfies Meta<typeof RecruitmentApplyCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '未申請' };

export const Guest: Story = {
  name: '未ログイン',
  args: { isLoggedIn: false },
  decorators: [
    (Story) => {
      const [request, setRequest] = useState<AuthPromptRequest | null>(null);

      return (
        <AuthPromptContext value={setRequest}>
          <Story />
          <AuthPromptDialog
            open={request !== null}
            request={request}
            onClose={() => setRequest(null)}
            onContinue={() => setRequest(null)}
          />
        </AuthPromptContext>
      );
    },
  ],
};

export const SubmitFailure: Story = {
  name: '送信失敗',
  args: {
    onApply: fn<RecruitmentApplyCardProps['onApply']>(async () =>
      err({ message: '参加を申請できませんでした' }),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'プレイヤーとして申請する' }),
    );
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      '参加を申請できませんでした',
    );
  },
};

export const Pending: Story = {
  name: '申請中',
  args: { participantStatus: 'PENDING' },
};

export const Closed: Story = {
  name: '締め切り',
  args: { sessionPhase: 'PREPARATION' },
};

export const LookingForKeeper: Story = {
  name: 'GM 募集中',
  args: { hasKeeper: false },
};
