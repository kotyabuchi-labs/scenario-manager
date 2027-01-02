import { expect, fn, mocked, userEvent, within } from 'storybook/test';

import {
  checkUserNameAvailability,
  leaveSignup,
  registerUser,
} from './actions';
import { SignupModal } from './SignupModal';

import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SignupModal',
  component: SignupModal,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs'],
  args: {
    isOpen: true,
    provider: 'discord',
    accountName: 'taro_trpg',
    onComplete: fn(),
    onLeave: fn(),
  },
} satisfies Meta<typeof SignupModal>;

export default meta;
type Story = StoryObj<typeof meta>;

const STEP2_ARGS = {
  isOpen: true,
  initialStep: 2,
  defaultUserName: 'taro_trpg',
  defaultNickname: '太郎',
} as const;

const STEP3_ARGS = {
  ...STEP2_ARGS,
  initialStep: 3,
} as const;

/** ユーザーIDの欄からフォーカスを外し、使えるかを確かめる。 */
const leaveUserName = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement.ownerDocument.body);
  await userEvent.click(canvas.getByRole('textbox', { name: /^ユーザーID/ }));
  await userEvent.tab();
  return canvas;
};

/**
 * Step 1: 基本情報入力（デフォルト）
 */
export const Step1Default: Story = {
  name: '手順1',
  args: {
    isOpen: true,
    defaultUserName: 'taro_trpg',
    defaultNickname: '太郎',
    avatarUrl: '/storybook/avatar-ren.jpg',
  },
};

/**
 * Step 1: バリデーションエラー状態
 */
export const Step1WithErrors: Story = {
  name: '手順1・エラーあり',
  args: {
    isOpen: true,
    defaultUserName: '',
    defaultNickname: '',
    avatarUrl: '/storybook/avatar-ren.jpg',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    const nextButton = canvas.getByRole('button', { name: /次へ/i });
    await userEvent.click(nextButton);
  },
};

/**
 * Step 1: ユーザー名チェック中
 */
export const Step1Checking: Story = {
  name: '手順1・確認中',
  args: {
    isOpen: true,
    defaultUserName: 'checking_name',
    defaultNickname: '太郎',
    avatarUrl: '/storybook/avatar-ren.jpg',
  },
  beforeEach: () => {
    const check =
      Promise.withResolvers<
        Awaited<ReturnType<typeof checkUserNameAvailability>>
      >();
    mocked(checkUserNameAvailability).mockReturnValueOnce(check.promise);
    return () => check.resolve(ok(true));
  },
  play: async ({ canvasElement }) => {
    const canvas = await leaveUserName(canvasElement);
    await expect(await canvas.findByText('確認中...')).toBeVisible();
  },
};

/**
 * Step 1: ユーザー名使用可能
 */
export const Step1Available: Story = {
  name: '手順1・使える',
  args: {
    isOpen: true,
    defaultUserName: 'unique_name',
    defaultNickname: '太郎',
    avatarUrl: '/storybook/avatar-ren.jpg',
  },
  beforeEach: () => {
    mocked(checkUserNameAvailability).mockResolvedValueOnce(ok(true));
  },
  play: async ({ canvasElement }) => {
    const canvas = await leaveUserName(canvasElement);
    await expect(await canvas.findByText('使用可能')).toBeVisible();
  },
};

/**
 * Step 1: ユーザー名使用済み
 */
export const Step1Taken: Story = {
  name: '手順1・使用済み',
  args: {
    isOpen: true,
    defaultUserName: 'existing_user',
    defaultNickname: '太郎',
    avatarUrl: '/storybook/avatar-ren.jpg',
  },
  beforeEach: () => {
    mocked(checkUserNameAvailability).mockResolvedValueOnce(ok(false));
  },
  play: async ({ canvasElement }) => {
    const canvas = await leaveUserName(canvasElement);
    await expect(
      await canvas.findByText('このユーザーIDは既に使用されています'),
    ).toBeVisible();
  },
};

/**
 * Step 2: 追加情報入力
 */
export const Step2Default: Story = {
  name: '手順2',
  args: STEP2_ARGS,
};

/**
 * Step 2: 入力済み状態
 */
export const Step2Filled: Story = {
  name: '手順2・入力済み',
  args: {
    ...STEP2_ARGS,
    defaultBio: 'TRPGが大好きです。CoC7版をメインに遊んでいます。',
    defaultFavoriteScenarios: '狂気山脈、悪霊の家',
  },
};

/**
 * Step 3: Discord DM 通知の同意
 */
export const Step3Default: Story = {
  name: '手順3',
  args: STEP3_ARGS,
};

export const Step3Mobile: Story = {
  name: '手順3（スマホ）',
  args: STEP3_ARGS,
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

/**
 * 送信中状態
 */
export const Submitting: Story = {
  name: '送信中',
  args: STEP3_ARGS,
  beforeEach: () => {
    const submission =
      Promise.withResolvers<Awaited<ReturnType<typeof registerUser>>>();
    mocked(registerUser).mockImplementationOnce(() => submission.promise);
    return () => submission.resolve(ok('storybook-user'));
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: '受け取る' }));
    await expect(
      await canvas.findByRole('button', { name: /登録中/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

export const SubmitError: Story = {
  name: '登録失敗',
  args: STEP3_ARGS,
  beforeEach: () => {
    mocked(registerUser).mockResolvedValueOnce(
      err({ message: 'ユーザー登録を完了できませんでした' }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: '受け取る' }));
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'ユーザー登録を完了できませんでした',
    );
  },
};

/**
 * 登録完了画面
 */
export const Completion: Story = {
  name: '登録完了',
  args: {
    isOpen: true,
    initialStep: 4,
    defaultUserName: 'taro_trpg',
    defaultNickname: '太郎',
    avatarUrl: '/storybook/avatar-ren.jpg',
  },
};

/**
 * 閉じた状態
 */
export const Closed: Story = {
  name: '閉じた状態',
  args: {
    isOpen: false,
  },
};

export const SubmitUnconfirmed: Story = {
  name: '登録の結果が分からない',
  args: STEP3_ARGS,
  beforeEach: () => {
    mocked(registerUser).mockRejectedValue(new TypeError('Failed to fetch'));
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: '受け取る' }));
    // 裏で送り直してから知らせる
    await expect(
      await canvas.findByRole('alert', {}, { timeout: 10_000 }),
    ).toHaveTextContent(
      'サーバーに接続できず、ユーザー登録を完了できたか確認できませんでした',
    );
  },
};

const GOOGLE_ARGS = {
  provider: 'google',
  accountName: 'akane@example.com',
} as const;

/** Google で登録する人。名前と画像は出さず、DM 通知の手順も無い。 */
export const GoogleStep1: Story = {
  name: 'Google・手順1',
  args: GOOGLE_ARGS,
};

export const GoogleStep1Mobile: Story = {
  name: 'Google・手順1（スマホ）',
  args: GOOGLE_ARGS,
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const GoogleStep2: Story = {
  name: 'Google・手順2',
  args: {
    ...GOOGLE_ARGS,
    initialStep: 2,
    defaultUserName: 'akane',
    defaultNickname: 'あかね',
  },
};

export const LeaveError: Story = {
  name: '「別の方法でログイン」の失敗',
  args: { ...GOOGLE_ARGS, defaultNickname: 'あかね' },
  beforeEach: () => {
    mocked(leaveSignup).mockResolvedValueOnce(
      err({ message: 'ログイン方法を選び直せませんでした' }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      canvas.getByRole('button', { name: '別の方法でログイン' }),
    );
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'ログイン方法を選び直せませんでした',
    );
  },
};
