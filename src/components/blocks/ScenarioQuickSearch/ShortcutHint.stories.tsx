import { ShortcutHint } from './ShortcutHint';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/ShortcutHint',
  component: ShortcutHint,
} satisfies Meta<typeof ShortcutHint>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Mac では ⌘K になる。スマホの幅では出さない。 */
export const Default: Story = { name: '既定' };
