import { endedSessionViews } from '../__mocks__/endedSessionView';
import { EndedSessionHeader } from './EndedSessionHeader';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/履歴の詳細/Components/EndedSessionHeader',
  component: EndedSessionHeader,
  args: { view: endedSessionViews.completed },
} satisfies Meta<typeof EndedSessionHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '完了' };

export const Cancelled: Story = {
  name: '中止',
  args: { view: endedSessionViews.cancelled },
};

export const Host: Story = {
  name: '主催',
  args: { view: endedSessionViews.host },
};

export const Spectator: Story = {
  name: '観戦',
  args: { view: endedSessionViews.spectator },
};

export const NoRole: Story = {
  name: '役割なし',
  args: { view: { ...endedSessionViews.completed, viewerRole: null } },
};
