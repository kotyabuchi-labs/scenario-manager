import { recapFixture } from '../__mocks__/endedSessionView';
import { SessionRecapCard } from './SessionRecapCard';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/履歴の詳細/Components/SessionRecapCard',
  component: SessionRecapCard,
  args: { recap: recapFixture },
} satisfies Meta<typeof SessionRecapCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Empty: Story = {
  name: '空',
  args: { recap: { result: '', body: '' } },
};
