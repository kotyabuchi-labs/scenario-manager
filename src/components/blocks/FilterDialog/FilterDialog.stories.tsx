import { Dialog } from '@ark-ui/react/dialog';
import { fn } from 'storybook/test';

import { FilterDialog } from './FilterDialog';

import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const pane = css({
  position: 'relative',
  w: 'sidePanelWidth',
  maxW: 'full',
  h: 'md',
});

const meta = {
  title: 'Blocks/FilterDialog',
  component: FilterDialog,
  decorators: [
    (Story) => (
      <Dialog.Root defaultOpen modal={false} closeOnInteractOutside={false}>
        <div className={pane}>
          <Story />
        </div>
      </Dialog.Root>
    ),
  ],
  args: {
    totalCount: 12,
    isDirty: false,
    onReset: fn(),
    onApply: fn(),
    children: (
      <label>
        <input type="checkbox" defaultChecked /> 募集中
      </label>
    ),
  },
} satisfies Meta<typeof FilterDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Dirty: Story = {
  name: '適用していない変更あり',
  args: { isDirty: true },
};

export const WithFeedback: Story = {
  name: '適用できなかった理由あり',
  args: {
    isDirty: true,
    feedback: <p role="alert">検索条件が多すぎます。</p>,
  },
};
