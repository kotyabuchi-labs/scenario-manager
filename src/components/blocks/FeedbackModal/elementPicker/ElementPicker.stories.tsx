import { useRef } from 'react';
import { fn } from 'storybook/test';

import { SamplePage } from '../__mocks__/SamplePage';
import { ElementPicker } from './ElementPicker';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/FeedbackModal/ElementPicker',
  component: ElementPicker,
  parameters: { layout: 'fullscreen' },
  args: { onPick: fn(), onCancel: fn(), cancelButtonRef: { current: null } },
  render: (args) => {
    const cancelButtonRef = useRef<HTMLButtonElement>(null);
    return (
      <>
        <SamplePage />
        <ElementPicker {...args} cancelButtonRef={cancelButtonRef} />
      </>
    );
  },
} satisfies Meta<typeof ElementPicker>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
