import { ToneToggle } from './ToneToggle';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/ToneToggle',
  component: ToneToggle,
} satisfies Meta<typeof ToneToggle>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 押すと Storybook のプレビュー全体の配色も切り替わる */
export const Default: Story = { name: '既定' };
