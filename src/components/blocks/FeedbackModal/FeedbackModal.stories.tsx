import { useState } from 'react';
import { expect, fn, mocked, waitFor, within } from 'storybook/test';

import { SamplePage } from './__mocks__/SamplePage';
import {
  checkRateLimitAction,
  createFeedbackAction,
  updateFeedbackAction,
} from './actions';
import { FeedbackModal } from './FeedbackModal';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { Button } from '@/components/elements/button/button';
import { FeedbackCategories } from '@/db/enum';
import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/FeedbackModal',
  component: FeedbackModal,
  parameters: {
    layout: 'fullscreen',
  },
  tags: ['autodocs'],
  args: {
    open: true,
    onOpenChange: fn(),
  },
} satisfies Meta<typeof FeedbackModal>;

export default meta;

type Story = StoryObj<typeof meta>;
type Play = NonNullable<Story['play']>;

const getDialog = (canvasElement: HTMLElement, name = 'フィードバックを送る') =>
  within(canvasElement.ownerDocument.body).findByRole('dialog', { name });

const selectCategory =
  (label: string): Play =>
  async ({ canvasElement, userEvent }) => {
    const dialog = within(await getDialog(canvasElement));
    await userEvent.click(dialog.getByText(label, { exact: true }));
    await expect(dialog.getByRole('radio', { name: label })).toBeChecked();
  };

const attachScreenshot: Play = async (context) => {
  await selectCategory(FeedbackCategories.BUG.label)(context);
  const dialogElement = await getDialog(context.canvasElement);
  const input =
    dialogElement.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('添付ファイルの入力欄が見つかりません');

  const response = await fetch('/storybook/scenario-umibe.jpg');
  const image = await response.blob();
  await context.userEvent.upload(
    input,
    new File([image], '一覧のスクリーンショット.jpg', { type: 'image/jpeg' }),
  );
  await expect(
    await within(dialogElement).findByRole('img', {
      name: '添付するスクリーンショット',
    }),
  ).toBeVisible();
};

const submitFeedback: Play = async ({ canvasElement, userEvent }) => {
  const dialog = within(await getDialog(canvasElement));
  await userEvent.type(
    dialog.getByRole('textbox', { name: /^タイトル/ }),
    '検索条件を保存したい',
  );
  await userEvent.type(
    dialog.getByRole('textbox', { name: /^詳細/ }),
    'よく使う検索条件を保存して次の検索でも使いたいです。',
  );
  await userEvent.click(dialog.getByRole('button', { name: '送信する' }));
};

export const Create: Story = {
  name: '機能要望',
  play: async ({ canvasElement }) => {
    const dialog = within(await getDialog(canvasElement));
    await expect(
      dialog.queryByRole('button', { name: 'スクリーンショットを添付' }),
    ).not.toBeInTheDocument();
  },
};

export const Bug: Story = {
  name: '不具合',
  play: selectCategory(FeedbackCategories.BUG.label),
};

export const WithScreenshot: Story = {
  name: '不具合・スクリーンショット付き',
  play: attachScreenshot,
};

export const CategorySelected: Story = {
  name: '画面・操作性',
  play: selectCategory(FeedbackCategories.UI_UX.label),
};

export const Other: Story = {
  name: 'その他',
  play: selectCategory(FeedbackCategories.OTHER.label),
};

export const RateLimited: Story = {
  name: '投稿上限',
  beforeEach: () => {
    mocked(checkRateLimitAction).mockResolvedValue(
      ok({ isLimited: true, remaining: 0 }),
    );
  },
  play: async ({ canvasElement }) => {
    const dialog = within(await getDialog(canvasElement));
    await waitFor(() =>
      expect(dialog.getByRole('status')).toHaveTextContent(
        'フィードバックを送れるのは1日10件までです。',
      ),
    );
    await waitFor(() =>
      expect(dialog.getByRole('button', { name: '閉じる' })).toHaveFocus(),
    );
  },
};

export const ValidationError: Story = {
  name: '入力エラー',
  play: async ({ canvasElement, userEvent }) => {
    const dialog = within(await getDialog(canvasElement));
    await userEvent.click(dialog.getByRole('button', { name: '送信する' }));
    await dialog.findByText('タイトルを入力してください');
    await dialog.findByText('詳細を入力してください');
  },
};

export const Submitting: Story = {
  name: 'スクリーンショット付きで送信中',
  beforeEach: () => {
    const submission =
      Promise.withResolvers<Awaited<ReturnType<typeof createFeedbackAction>>>();
    mocked(createFeedbackAction).mockImplementationOnce(
      () => submission.promise,
    );
    return () => submission.resolve(ok(undefined));
  },
  play: async (context) => {
    await attachScreenshot(context);
    await submitFeedback(context);
    const dialog = within(await getDialog(context.canvasElement));
    await expect(
      await dialog.findByRole('button', { name: /送信中/ }),
    ).toHaveAttribute('aria-disabled', 'true');
    await expect(
      dialog.getByRole('button', { name: 'スクリーンショットを外す' }),
    ).toBeDisabled();
  },
};

export const SubmitError: Story = {
  name: '送信失敗',
  beforeEach: () => {
    mocked(createFeedbackAction).mockResolvedValueOnce(
      err({
        message: 'フィードバックを送れませんでした',
      }),
    );
  },
  play: async (context) => {
    await submitFeedback(context);
    const dialog = within(await getDialog(context.canvasElement));
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      'フィードバックを送れませんでした',
    );
  },
};

export const SubmitUnconfirmed: Story = {
  name: '送信の結果が分からない',
  beforeEach: () => {
    mocked(createFeedbackAction).mockRejectedValue(
      new TypeError('Failed to fetch'),
    );
  },
  play: async (context) => {
    await submitFeedback(context);
    const dialog = within(await getDialog(context.canvasElement));
    // 裏で送り直してから知らせる
    await expect(
      await dialog.findByRole('alert', {}, { timeout: 10_000 }),
    ).toHaveTextContent(
      'サーバーに接続できず、フィードバックを送れたか確認できませんでした',
    );
  },
};

export const LimitReachedOnSubmit: Story = {
  name: '送るときに投稿上限',
  beforeEach: () => {
    mocked(createFeedbackAction).mockResolvedValueOnce(
      err({
        message:
          'フィードバックを送れるのは1日10件までです。明日また送れます。',
      }),
    );
  },
  play: async (context) => {
    await submitFeedback(context);
    const dialog = within(await getDialog(context.canvasElement));
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      'フィードバックを送れるのは1日10件までです。明日また送れます。',
    );
  },
};

export const DuplicatePost: Story = {
  name: '直前の投稿とほぼ同じ',
  beforeEach: () => {
    mocked(createFeedbackAction).mockResolvedValueOnce(
      err({
        message: '直前の投稿とほぼ同じ内容です。',
        previousPost: {
          feedbackId: '01KDTB0000000000000000000A',
          title: '募集一覧でシステムを2つ選ぶと、1件も出なくなる',
        },
      }),
    );
  },
  play: async (context) => {
    await submitFeedback(context);
    const dialog = within(await getDialog(context.canvasElement));
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      '直前の投稿とほぼ同じ内容です。',
    );
  },
};

export const DuplicatePostMobile: Story = {
  ...DuplicatePost,
  name: '直前の投稿とほぼ同じ（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const LoginExpired: Story = {
  name: '送るときにログインが切れていた',
  decorators: [
    (Story) => (
      <AuthPromptProvider>
        <Story />
      </AuthPromptProvider>
    ),
  ],
  beforeEach: () => {
    mocked(createFeedbackAction).mockResolvedValueOnce(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
  },
  play: async (context) => {
    await submitFeedback(context);
    const prompt = await getDialog(
      context.canvasElement,
      'ログイン / 新規登録',
    );
    await waitFor(() => expect(prompt).toBeVisible());
    await expect(prompt).toHaveTextContent(
      'ログインが切れたため、フィードバックを送れませんでした。',
    );
  },
};

export const LoginExpiredMobile: Story = {
  ...LoginExpired,
  name: '送るときにログインが切れていた（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Complete: Story = {
  name: '完了',
  play: async (context) => {
    await submitFeedback(context);
    const dialog = within(await getDialog(context.canvasElement));
    await dialog.findByText(
      'フィードバックを送信しました。ありがとうございます。',
      {},
      { timeout: 3000 },
    );
  },
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: {
    viewport: { value: 'smartphone390', isRotated: false },
  },
};

export const Interactive: Story = {
  name: '操作できる',
  render: (args) => {
    const [open, setOpen] = useState(false);

    return (
      <>
        <Button onClick={() => setOpen(true)}>フィードバックを開く</Button>
        <FeedbackModal
          {...args}
          open={open}
          onOpenChange={({ open: nextOpen }) => setOpen(nextOpen)}
        />
      </>
    );
  },
};

export const PickElement: Story = {
  name: '画面の要素を選ぶ',
  // ダイアログを隠す間に、親へ閉じる通知が届いても選び続けられるかを見るため、開閉を持たせる
  render: (args) => {
    const [open, setOpen] = useState(true);

    return (
      <>
        <SamplePage />
        <Button onClick={() => setOpen(true)}>送るダイアログを開く</Button>
        <FeedbackModal
          {...args}
          open={open}
          onOpenChange={({ open: nextOpen }) => setOpen(nextOpen)}
        />
      </>
    );
  },
};

export const PickElementMobile: Story = {
  ...PickElement,
  name: '画面の要素を選ぶ（スマホ）',
  globals: {
    viewport: { value: 'smartphone390', isRotated: false },
  },
};

const editArgs = {
  editTarget: {
    feedbackId: '01KDTB0000000000000000000A',
    category: FeedbackCategories.BUG.value,
    title: '検索条件を変更すると表示が崩れる',
    description: 'シナリオ一覧で検索条件を変更した直後に表示が崩れます。',
  },
} satisfies NonNullable<Story['args']>;

export const Edit: Story = {
  name: '編集',
  args: editArgs,
};

export const EditComplete: Story = {
  name: '更新のあと',
  args: editArgs,
  play: async ({ canvasElement, userEvent }) => {
    const dialog = within(
      await getDialog(canvasElement, 'フィードバックを編集'),
    );
    await userEvent.click(dialog.getByRole('button', { name: '更新する' }));
    await waitFor(() =>
      expect(dialog.getByRole('status')).toHaveTextContent(
        'フィードバックを更新しました。',
      ),
    );
    await expect(updateFeedbackAction).toHaveBeenCalled();
    await waitFor(() =>
      expect(dialog.getByRole('button', { name: '閉じる' })).toHaveFocus(),
    );
  },
};
