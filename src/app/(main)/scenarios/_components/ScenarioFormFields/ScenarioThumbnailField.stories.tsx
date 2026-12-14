import { useState } from 'react';
import { isNil } from 'ramda';
import { expect, fn } from 'storybook/test';

import { ScenarioThumbnailField } from './ScenarioThumbnailField';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const COVER_IMAGE = '/storybook/scenario-umibe.jpg';

const meta = {
  title: 'Pages/Scenarios/共通/Components/ScenarioThumbnailField',
  component: ScenarioThumbnailField,
  args: { onChange: fn(), onRemove: fn() },
  render: (args) => {
    const [value, setValue] = useState(args.value);

    return (
      <ScenarioThumbnailField
        {...args}
        value={value}
        onChange={(details) => {
          setValue(COVER_IMAGE);
          args.onChange(details);
        }}
        onRemove={() => {
          setValue(null);
          args.onRemove();
        }}
      />
    );
  },
} satisfies Meta<typeof ScenarioThumbnailField>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Unselected: Story = {
  name: '未選択',
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('button', { name: '画像を選ぶ' }),
    ).toBeVisible();
  },
};

export const Selected: Story = {
  name: '選択済み',
  play: async ({ canvas, canvasElement, userEvent }) => {
    const input =
      canvasElement.querySelector<HTMLInputElement>('input[type="file"]');
    if (isNil(input)) throw new Error('画像の入力欄がありません');

    const file = new File(['cover'], 'cover.jpg', { type: 'image/jpeg' });
    await userEvent.upload(input, file);
    await expect(
      await canvas.findByRole('img', { name: 'サムネイル画像のプレビュー' }),
    ).toBeVisible();
  },
};

export const Invalid: Story = {
  name: 'エラー',
  args: { error: { message: '画像のサイズは5MBまでです' } },
};

export const Preview: Story = {
  name: 'プレビューあり',
  args: { value: COVER_IMAGE },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('button', { name: 'サムネイル画像を外す' }),
    ).toBeVisible();
  },
};

export const UnselectedMobile: Story = {
  ...Unselected,
  name: '未選択（スマホ）',
  globals: mobile,
};

export const SelectedMobile: Story = {
  ...Selected,
  name: '選択済み（スマホ）',
  globals: mobile,
};

export const InvalidMobile: Story = {
  ...Invalid,
  name: 'エラー（スマホ）',
  globals: mobile,
};

export const PreviewMobile: Story = {
  ...Preview,
  name: 'プレビューあり（スマホ）',
  globals: mobile,
};
