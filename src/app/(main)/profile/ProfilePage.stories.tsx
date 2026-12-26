import { expect, mocked } from 'storybook/test';

import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../.storybook/components/PageStoryFrame';
import { profileSettingsArgs } from './__mocks__/profile';
import { ProfileSettings } from './_components/ProfileSettings';
import { updateProfile } from './actions';
import ProfileLoading from './loading';

import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Profile/設定',
  component: ProfileSettings,
  args: profileSettingsArgs,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/profile' } },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story) => (
      <PageStoryFrame
        user={{
          ...pageStoryUser,
          nickname: profileSettingsArgs.initialValues.nickname,
        }}
      >
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof ProfileSettings>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

const editNickname: NonNullable<Story['play']> = async ({
  canvas,
  userEvent,
}) => {
  const nickname = canvas.getByRole('textbox', { name: /表示名/ });
  await userEvent.clear(nickname);
  await userEvent.type(nickname, 'あかねTRPG');
  await expect(await canvas.findByText('未保存の変更があります')).toBeVisible();
};

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = { name: 'スマホ', globals: mobile };

export const Invalid: Story = {
  name: '入力エラー',
  play: async ({ canvas, userEvent }) => {
    await userEvent.clear(canvas.getByRole('textbox', { name: /表示名/ }));
    await expect(
      await canvas.findByText('入力内容を直すと更新できます'),
    ).toBeVisible();
  },
};
export const InvalidMobile: Story = {
  ...Invalid,
  name: '入力エラー（スマホ）',
  globals: mobile,
};

export const Unsaved: Story = { name: '未保存', play: editNickname };
export const UnsavedMobile: Story = {
  ...Unsaved,
  name: '未保存（スマホ）',
  globals: mobile,
};

export const Pending: Story = {
  name: '送信中',
  beforeEach: () => {
    const response =
      Promise.withResolvers<Awaited<ReturnType<typeof updateProfile>>>();
    mocked(updateProfile).mockReturnValue(response.promise);
    return () => response.resolve(ok(undefined));
  },
  play: async (context) => {
    await editNickname(context);
    const { canvas, userEvent } = context;
    await userEvent.click(canvas.getByRole('button', { name: '更新する' }));
    await expect(
      await canvas.findByText('プロフィールを更新しています'),
    ).toBeVisible();
  },
};
export const PendingMobile: Story = {
  ...Pending,
  name: '送信中（スマホ）',
  globals: mobile,
};

const saveError = 'このユーザーIDは既に使用されています';
export const Failed: Story = {
  name: '更新失敗',
  beforeEach: () => {
    mocked(updateProfile).mockResolvedValue(
      err({ message: saveError, field: 'userName' }),
    );
  },
  play: async ({ canvas, userEvent }) => {
    const userName = canvas.getByRole('textbox', { name: /ユーザーID/ });
    await userEvent.clear(userName);
    await userEvent.type(userName, 'trpg_player');
    await expect(
      await canvas.findByText('未保存の変更があります'),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: '更新する' }));
    await expect(await canvas.findByText(saveError)).toBeVisible();
  },
};
export const FailedMobile: Story = {
  ...Failed,
  name: '更新失敗（スマホ）',
  globals: mobile,
};

export const Loading: Story = {
  name: '読み込み中',
  render: () => <ProfileLoading />,
};
export const LoadingMobile: Story = {
  ...Loading,
  name: '読み込み中（スマホ）',
  globals: mobile,
};
