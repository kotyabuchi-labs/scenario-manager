import { expect, mocked, userEvent, waitFor, within } from 'storybook/test';

import { PageStoryFrame } from '../../../../../.storybook/components/PageStoryFrame';
import { answerDiscordDm } from './actions';
import { DiscordDmPrompt } from './DiscordDmPrompt';
import { DISCORD_DM_ANSWER_FAILURE_MESSAGES } from './schema';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { DiscordDmAnswerFailure } from './schema';

const meta = {
  title: 'Layouts/DiscordDmPrompt',
  component: DiscordDmPrompt,
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/home' } },
  },
  args: { userId: '01HKEEPER00000000000000001', needsAnswer: true },
  // 背後のページの操作へフォーカスが移らないことまで確かめられるよう、アプリの外枠と一緒に出す
  render: (args) => (
    <PageStoryFrame>
      <h1>ホーム</h1>
      <DiscordDmPrompt {...args} />
    </PageStoryFrame>
  ),
} satisfies Meta<typeof DiscordDmPrompt>;

export default meta;
type Story = StoryObj<typeof meta>;

const failWith = (reason: DiscordDmAnswerFailure['reason']) => () => {
  mocked(answerDiscordDm).mockResolvedValue(
    err({ reason, message: DISCORD_DM_ANSWER_FAILURE_MESSAGES[reason] }),
  );
};

/** 開いた少しあとに質問へフォーカスが移るので、それを待ってから答える。 */
const accept = async (canvasElement: HTMLElement) => {
  const body = within(canvasElement.ownerDocument.body);
  await waitFor(() =>
    expect(
      body.getByRole('heading', {
        name: 'DiscordのDMで通知を受け取りますか？',
      }),
    ).toHaveFocus(),
  );
  await userEvent.click(body.getByRole('button', { name: '受け取る' }));
  return body;
};

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Submitting: Story = {
  name: '保存中',
  beforeEach: () => {
    const submission =
      Promise.withResolvers<Awaited<ReturnType<typeof answerDiscordDm>>>();
    mocked(answerDiscordDm).mockImplementationOnce(() => submission.promise);
    return () => submission.resolve({ success: true, data: undefined });
  },
  play: async ({ canvasElement }) => {
    const body = await accept(canvasElement);
    await expect(
      await body.findByRole('button', { name: /保存中/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

export const SaveError: Story = {
  name: '保存の失敗',
  beforeEach: failWith('failed'),
  play: async ({ canvasElement }) => {
    const body = await accept(canvasElement);
    await expect(await body.findByRole('alert')).toHaveTextContent(
      '回答を保存できませんでした。もう一度お試しください',
    );
  },
};

export const AlreadyAnswered: Story = {
  name: '別の画面で回答済み',
  beforeEach: failWith('already-answered'),
  play: async ({ canvasElement }) => {
    const body = await accept(canvasElement);
    await expect(await body.findByRole('alert')).toHaveTextContent(
      '別の画面ですでに回答済み',
    );
    await expect(body.getByRole('button', { name: '閉じる' })).toHaveFocus();
  },
};

export const ViewerChanged: Story = {
  name: 'ログインの状態が変わった',
  beforeEach: failWith('viewer-changed'),
  play: async ({ canvasElement }) => {
    const body = await accept(canvasElement);
    await expect(await body.findByRole('alert')).toHaveTextContent(
      'ログインの状態が変わったため',
    );
    await expect(body.getByRole('button', { name: '閉じる' })).toHaveFocus();
  },
};
