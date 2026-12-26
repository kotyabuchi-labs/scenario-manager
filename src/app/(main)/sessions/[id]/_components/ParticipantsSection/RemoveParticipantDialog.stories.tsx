import { createRef } from 'react';
import { useArgs } from 'storybook/preview-api';
import { expect, fn, mocked, within } from 'storybook/test';

import { removeParticipantAction } from '../../actions';
import { RemoveParticipantDialog } from './RemoveParticipantDialog';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/RemoveParticipantDialog',
  component: RemoveParticipantDialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions/story' } },
  },
  args: {
    sessionId: '01HSESSION0000000000000001',
    target: {
      userId: '01HPLAYER000000000000000001',
      name: '潮見',
      isLastKeeper: false,
      isCreator: false,
    },
    open: true,
    onOpenChange: fn(),
    onRestore: () => {},
    headingRef: createRef<HTMLElement>(),
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <RemoveParticipantDialog
        {...args}
        onOpenChange={(details) => {
          args.onOpenChange(details);
          updateArgs(details);
        }}
      />
    );
  },
} satisfies Meta<typeof RemoveParticipantDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'mobile1' } },
};

/** ただ1人の GM を外すとき。GM がいなくなることを知らせる。 */
export const Keeper: Story = {
  name: 'GM を外す',
  args: {
    target: {
      userId: '01HKEEPER00000000000000001',
      name: '遥',
      isLastKeeper: true,
      isCreator: false,
    },
  },
};

/** GM が作成者を外すとき。作成者が管理もできなくなることを知らせる。 */
export const Creator: Story = {
  name: '作成者を外す',
  args: {
    target: {
      userId: '01HCREATOR0000000000000001',
      name: '澪',
      isLastKeeper: false,
      isCreator: true,
    },
  },
};

export const CreatorMobile: Story = {
  ...Creator,
  name: '作成者を外す（スマホ）',
  globals: { viewport: { value: 'mobile1' } },
};

/** 応答を待っている間。閉じることも、もう一度送ることもできない。 */
export const Submitting: Story = {
  name: '送信中',
  beforeEach: () => {
    mocked(removeParticipantAction).mockReturnValueOnce(new Promise(() => {}));
  },
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await page.findByRole('button', { name: '外す' }));
    await expect(
      await page.findByRole('button', { name: '外しています...' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

const errorMessage = '参加者を外せませんでした';

/** 送信に失敗し、メッセージを残してエラーを表示する。 */
export const SubmitFailed: Story = {
  name: '送信失敗',
  beforeEach: () => {
    mocked(removeParticipantAction).mockResolvedValueOnce(
      err({ message: errorMessage }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    const dialog = within(
      await page.findByRole('dialog', { name: '潮見さんを参加者から外す' }),
    );
    const message = dialog.getByRole('textbox', {
      name: '潮見さんへのメッセージ',
    });
    await userEvent.type(message, '連絡が取れなかったため');
    await userEvent.click(dialog.getByRole('button', { name: '外す' }));
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      errorMessage,
    );
    await expect(message).toHaveValue('連絡が取れなかったため');
  },
};
