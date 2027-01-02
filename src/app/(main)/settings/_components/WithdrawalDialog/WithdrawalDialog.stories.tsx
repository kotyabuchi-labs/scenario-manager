import { expect, mocked, userEvent, within } from 'storybook/test';

import { withdrawalSessions } from '../../__mocks__/withdrawalSessions';
import { loadWithdrawalSessions, withdraw } from '../../withdrawalActions';
import { WithdrawalDialog } from './WithdrawalDialog';

import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { WithdrawalSession } from '../../interface';

const showSessions = (sessions: WithdrawalSession[]) =>
  mocked(loadWithdrawalSessions).mockResolvedValue(ok(sessions));

const open = async (canvasElement: HTMLElement) => {
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: '退会する' }),
  );
  return within(canvasElement.ownerDocument.body);
};

const confirm = async (canvasElement: HTMLElement) => {
  const body = await open(canvasElement);
  await userEvent.type(
    await body.findByRole('textbox', {
      name: '確認のため「退会する」と入力してください',
    }),
    '退会する{Enter}',
  );
  return body;
};

const smartphone = {
  viewport: { value: 'smartphone390', isRotated: false },
} as const;

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/WithdrawalDialog',
  component: WithdrawalDialog,
  beforeEach: () => {
    showSessions(withdrawalSessions);
  },
  play: async ({ canvasElement }) => {
    const body = await open(canvasElement);
    await expect(
      await body.findByRole('alertdialog', { name: '退会しますか？' }),
    ).toBeVisible();
  },
} satisfies Meta<typeof WithdrawalDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '中止になるセッションがある' };

export const DefaultMobile: Story = {
  name: '中止になるセッションがある（スマホ）',
  globals: smartphone,
};

export const LeavingOnly: Story = {
  name: '外れるセッションだけ',
  beforeEach: () => {
    showSessions(withdrawalSessions.filter(({ willCancel }) => !willCancel));
  },
};

export const WithoutSessions: Story = {
  name: 'セッションなし',
  beforeEach: () => {
    showSessions([]);
  },
};

const manySessions = Array.from({ length: 6 }, (_, page) =>
  withdrawalSessions.map((session, index) => ({
    ...session,
    sessionId: `01KC${String(page * 10 + index).padStart(22, '0')}`,
  })),
).flat();

export const ManySessions: Story = {
  name: 'セッションが多い',
  beforeEach: () => {
    showSessions(manySessions);
  },
};

export const ManySessionsMobile: Story = {
  ...ManySessions,
  name: 'セッションが多い（スマホ）',
  globals: smartphone,
};

export const Loading: Story = {
  name: '読み込み中',
  beforeEach: () => {
    mocked(loadWithdrawalSessions).mockReturnValue(new Promise(() => {}));
  },
  play: async ({ canvasElement }) => {
    await open(canvasElement);
  },
};

export const LoadFailed: Story = {
  name: '読み込み失敗',
  beforeEach: () => {
    // 「再試行」を押すと読み込める
    mocked(loadWithdrawalSessions).mockResolvedValueOnce(
      err({ message: 'セッションを読み込めませんでした' }),
    );
  },
  play: async ({ canvasElement }) => {
    await open(canvasElement);
  },
};

export const Submitting: Story = {
  name: '送信中',
  beforeEach: () => {
    mocked(withdraw).mockReturnValue(new Promise(() => {}));
  },
  play: async ({ canvasElement }) => {
    await confirm(canvasElement);
  },
};

export const Failed: Story = {
  name: '失敗',
  beforeEach: () => {
    mocked(withdraw).mockResolvedValue(
      err({ message: '退会できませんでした' }),
    );
  },
  play: async ({ canvasElement }) => {
    const body = await confirm(canvasElement);
    await expect(await body.findByText('退会できませんでした')).toBeVisible();
  },
};
