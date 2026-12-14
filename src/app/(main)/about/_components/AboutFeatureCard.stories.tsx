import { AboutFeatureCard } from './AboutFeatureCard';
import { ABOUT_FEATURES } from './content';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/About/サービスについて/Components/AboutFeatureCard',
  component: AboutFeatureCard,
  args: { feature: ABOUT_FEATURES[0] },
} satisfies Meta<typeof AboutFeatureCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
