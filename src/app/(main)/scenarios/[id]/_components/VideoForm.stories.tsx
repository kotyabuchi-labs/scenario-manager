import { fn } from 'storybook/test';

import { registrableSessionFixtures } from './ScenarioDetailPanel/fixtures';
import { VideoForm } from './VideoForm';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/VideoForm',
  component: VideoForm,
  parameters: { layout: 'padded' },
  args: {
    id: 'video-form-story',
    sessions: registrableSessionFixtures,
    initialValues: {
      videoUrl: '',
      title: '',
      sessionId: registrableSessionFixtures[0]?.gameSessionId ?? '',
      spoiler: false,
    },
    urlError: null,
    onSubmit: fn(),
  },
} satisfies Meta<typeof VideoForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const UrlRejected: Story = {
  name: '登録済みの動画',
  args: {
    initialValues: {
      ...meta.args.initialValues,
      videoUrl: 'https://youtu.be/jNQXAC9IVRw',
      title: '【CoC】深海より還る声 前編',
    },
    urlError: 'この動画は既に登録されています',
  },
};
