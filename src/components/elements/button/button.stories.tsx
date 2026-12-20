import { Button } from './button';

import { button } from '@/styled-system/recipes';

import type { Meta, StoryObj } from '@storybook/react';

const { size: sizes, variant: variants, status: statuses } = button.variantMap;

const meta = {
  title: 'Elements/Button',
  component: Button,
  tags: ['autodocs'],
  argTypes: {
    status: {
      control: 'select',
      options: statuses,
    },
    variant: {
      control: 'select',
      options: variants,
    },
    size: {
      control: 'select',
      options: sizes,
    },
    loading: {
      control: 'boolean',
    },
    loadingText: {
      control: 'text',
    },
    disabled: {
      control: 'boolean',
    },
  },
} satisfies Meta<typeof Button>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  args: {
    status: 'primary',
    variant: 'solid',
    size: 'md',
    loading: false,
    loadingText: 'Loading...',
    disabled: false,
  },
  render: (args) => <Button {...args}>{args.children ?? 'Button'}</Button>,
};

export const PrimaryOutline: Story = {
  name: '主要・枠線',
  args: { variant: 'outline', status: 'primary' },
  render: (args) => <Button {...args}>Primary Outline</Button>,
};

export const SecondaryOutline: Story = {
  name: '補助・枠線',
  args: { variant: 'outline', status: 'secondary' },
  render: (args) => <Button {...args}>Secondary Outline</Button>,
};

export const Text: Story = {
  name: 'テキスト',
  args: { variant: 'text', status: 'secondary', size: 'sm' },
  render: (args) => <Button {...args}>日時を追加</Button>,
};

export const AllVariants: Story = {
  name: 'すべてのバリエーション',
  render: () => (
    <table>
      <thead>
        <tr>
          <th scope="col">Variant / Status</th>
          {sizes.map((size) => (
            <th key={size} scope="col">
              {size}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {variants.flatMap((variant) =>
          statuses.map((status) => (
            <tr key={`${variant}-${status}`}>
              <th scope="row">
                {variant} / {status}
              </th>
              {sizes.map((size) => (
                <td key={size}>
                  <Button size={size} variant={variant} status={status}>
                    Button
                  </Button>
                </td>
              ))}
            </tr>
          )),
        )}
      </tbody>
    </table>
  ),
};

export const Expanded: Story = {
  name: '展開',
  args: { variant: 'subtle', status: 'secondary', 'aria-expanded': true },
  render: (args) => <Button {...args}>絞り込み</Button>,
};
