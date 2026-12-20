import { expect, waitFor, within } from 'storybook/test';

import { ScrollArea } from './scroll-area';

import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

// Story 用の見本の枠（高さの上限と面）
const frame = css({
  maxHeight: '60',
  width: '80',
  bg: 'bg.panel',
  borderRadius: '2xl',
});

const content = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  p: '4',
});

const row = css({
  p: '3',
  borderRadius: 'lg',
  bg: 'bg.card',
  color: 'text.body',
  fontSize: 'sm',
});

const rows = (count: number) =>
  Array.from({ length: count }, (_, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: 並びが変わらない見本の行
    <div key={index} className={row}>
      項目 {index + 1}
    </div>
  ));

const meta = {
  title: 'Elements/ScrollArea',
  component: ScrollArea,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: { className: frame, viewportClassName: content },
} satisfies Meta<typeof ScrollArea>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中身が枠を超えるとき。下端がぼけ、スクロールすると上端もぼける */
export const Overflowing: Story = {
  name: 'はみ出す',
  args: { children: rows(20) },
  play: async ({ canvasElement }) => {
    const viewport = within(canvasElement)
      .getByText('項目 1')
      .closest<HTMLElement>('[data-can-scroll-down]');
    await waitFor(() =>
      expect(viewport).toHaveAttribute('data-can-scroll-down', 'true'),
    );
    await expect(viewport).toHaveAttribute('data-can-scroll-up', 'false');
    await expect(within(canvasElement).getByText('項目 1')).toBeVisible();
  },
};

/** 中身が枠に収まるとき。ぼかさない */
export const Fitting: Story = { name: '収まる', args: { children: rows(3) } };

export const HiddenScrollbar: Story = {
  name: 'スクロールバーなし',
  ...Overflowing,
  args: { ...Overflowing.args, scrollbar: 'hidden' },
};
