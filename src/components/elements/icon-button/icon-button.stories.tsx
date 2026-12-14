import { Heart } from '@phosphor-icons/react/ssr';

import { IconButton } from './icon-button';

import { button } from '@/styled-system/recipes';

import type { Meta, StoryObj } from '@storybook/react';

const { size: sizes, variant: variants, status: statuses } = button.variantMap;

const meta = {
  title: 'Elements/IconButton',
  component: IconButton,
  tags: ['autodocs'],
  argTypes: {
    status: {
      control: { type: 'select' },
      options: statuses,
    },
    variant: {
      control: { type: 'select' },
      options: variants,
    },
    size: {
      control: { type: 'select' },
      options: sizes,
    },
    loading: {
      control: { type: 'boolean' },
    },
    loadingText: {
      control: { type: 'text' },
    },
    disabled: {
      control: { type: 'boolean' },
    },
  },
} satisfies Meta<typeof IconButton>;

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
  render: (args) => (
    <IconButton aria-label="Like" {...args}>
      <Heart size={24} />
    </IconButton>
  ),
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
                  <IconButton
                    aria-label={`${variant} ${status} ${size}`}
                    size={size}
                    variant={variant}
                    status={status}
                  >
                    <Heart />
                  </IconButton>
                </td>
              ))}
            </tr>
          )),
        )}
      </tbody>
    </table>
  ),
};
