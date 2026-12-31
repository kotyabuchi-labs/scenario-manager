import { expect, fn, screen, userEvent } from 'storybook/test';

import { registrableSessionFixtures } from './ScenarioDetailPanel/fixtures';
import { VideoFormDialog } from './VideoFormDialog';

import type { Meta, StoryObj } from '@storybook/react';

const filled = {
  videoUrl: 'https://youtu.be/jNQXAC9IVRw?t=10',
  title: '【CoC】深海より還る声 振り返り雑談',
  sessionId: registrableSessionFixtures[0]?.gameSessionId ?? '',
  spoiler: true,
};

const meta = {
  title: 'Pages/Scenarios/詳細/Components/VideoFormDialog',
  component: VideoFormDialog,
  parameters: { layout: 'fullscreen' },
  args: {
    open: true,
    onClose: fn(),
    scenarioName: '深海より還る声',
    sessions: registrableSessionFixtures,
    initialValues: { ...filled, videoUrl: '', title: '', spoiler: false },
    onSubmit: fn(),
    failure: null,
    isSaveUnknown: false,
    onCheckList: fn(),
    submitRef: { current: null },
    onExitComplete: fn(),
  },
} satisfies Meta<typeof VideoFormDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Filled: Story = {
  name: '入力済み',
  args: { initialValues: filled },
};

export const Duplicated: Story = {
  name: '登録済みの動画',
  args: {
    initialValues: filled,
    failure: { message: 'この動画は既に登録されています', field: 'videoUrl' },
  },
};

export const SaveFailed: Story = {
  name: '登録に失敗',
  args: {
    initialValues: filled,
    failure: { message: '動画を登録できませんでした' },
  },
};

const unknown = {
  initialValues: filled,
  failure: { message: '動画を登録できたか確認できませんでした' },
  isSaveUnknown: true,
};

export const SaveUnknown: Story = {
  name: '登録できたか分からない',
  args: unknown,
};

export const SaveUnknownMobile: Story = {
  name: '登録できたか分からない（スマホ）',
  args: unknown,
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Invalid: Story = {
  name: '入力の誤り',
  play: async () => {
    await userEvent.click(
      await screen.findByRole('button', { name: '登録する' }),
    );
    await expect(
      await screen.findByText('タイトルを入力してください'),
    ).toBeVisible();
  },
};
