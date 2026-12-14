import { Card } from './card';

import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/Card',
  component: Card,
  tags: ['autodocs'],
  argTypes: {
    padding: {
      control: 'select',
      options: ['none', 'sm', 'md', 'lg'],
    },
    radius: {
      control: 'select',
      options: ['md', 'lg'],
    },
    overflow: {
      control: 'select',
      options: ['hidden', 'visible'],
    },
    interactive: {
      control: 'boolean',
    },
  },
} satisfies Meta<typeof Card>;

export default meta;

type Story = StoryObj<typeof meta>;

const containerStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '6',
  p: '6',
  bg: 'bg.page',
});

const overflowLink = css({
  p: '6',
  borderRadius: '3xl',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const Default: Story = {
  name: '既定',
  render: (args) => (
    <div className={containerStyle}>
      <Card {...args}>
        <h3>Card Title</h3>
        <p>This is a default card.</p>
      </Card>
    </div>
  ),
};

export const AllVariants: Story = {
  name: 'すべてのバリエーション',
  render: () => (
    <div className={containerStyle}>
      <Card asChild radius="lg">
        <section id="card-radius-lg">
          <h3>角丸 24px（lg）</h3>
          <Card padding="md" radius="md">
            角丸 20px（md）
          </Card>
        </section>
      </Card>
      <Card asChild interactive>
        <a href="#card-radius-lg">ホバーで色が変わるカード</a>
      </Card>
      <Card asChild interactive>
        <a href="#card-radius-lg" aria-current="page">
          選択中のカード
        </a>
      </Card>
      <Card overflow="visible" padding="none">
        <a className={overflowLink} href="#card-radius-lg">
          Tab でカードの外側にフォーカスリングを表示
        </a>
      </Card>
    </div>
  ),
};
