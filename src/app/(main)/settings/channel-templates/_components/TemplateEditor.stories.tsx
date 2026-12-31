import { fn } from 'storybook/test';

import { cocTemplate } from '../__mocks__/templates';
import { TemplateEditor } from './TemplateEditor';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/TemplateEditor',
  component: TemplateEditor,
  args: {
    editing: cocTemplate,
    initialValues: cocTemplate,
    sessionCount: 0,
    isTitleFocused: false,
    onCreated: fn(),
    onDeleted: fn(),
  },
} satisfies Meta<typeof TemplateEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = { name: 'スマホ', globals: mobile };
export const NewTemplate: Story = {
  name: '新しく作る',
  args: {
    editing: 'blank',
    initialValues: { name: '', channels: cocTemplate.channels.slice(0, 1) },
  },
};
