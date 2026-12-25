import { PRIVACY_SECTIONS } from './content';
import { PrivacySection } from './PrivacySection';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Privacy/プライバシーポリシー/Components/PrivacySection',
  component: PrivacySection,
  args: { section: PRIVACY_SECTIONS.collected },
} satisfies Meta<typeof PrivacySection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
