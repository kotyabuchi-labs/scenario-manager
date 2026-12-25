import { ScenarioTermsNote } from './ScenarioTermsNote';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/作成/Components/ScenarioTermsNote',
  component: ScenarioTermsNote,
  args: { id: 'terms-note', lead: '登録すると、' },
} satisfies Meta<typeof ScenarioTermsNote>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
