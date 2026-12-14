import { Chip } from '../Chip';
import { Input } from '../input';
import { Textarea } from '../textarea';
import { FormField } from './form-field';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/FormField',
  component: FormField,
  tags: ['autodocs'],
  argTypes: {
    label: {
      control: 'text',
      description: 'ラベルテキスト',
    },
    id: {
      control: 'text',
      description: '入力要素のID（指定時はlabel要素を使用）',
    },
    required: {
      control: 'boolean',
      description: '必須マーク表示',
    },
    hint: {
      control: 'text',
      description: 'ヒントテキスト',
    },
    error: {
      control: 'object',
      description: 'エラーオブジェクト',
    },
  },
} satisfies Meta<typeof FormField>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * テキスト入力フィールド（単一入力）
 */
export const WithInput: Story = {
  name: '入力欄',
  args: {
    label: 'シナリオ名',
    id: 'name',
    required: true,
    children: null,
  },
  render: (args) => (
    <FormField {...args}>
      <Input id={args.id} placeholder="シナリオ名を入力" />
    </FormField>
  ),
};

/**
 * テキストエリア（単一入力）
 */
export const WithTextarea: Story = {
  name: '複数行の入力欄',
  args: {
    label: '概要',
    id: 'description',
    hint: '2000文字以内',
    children: null,
  },
  render: (args) => (
    <FormField {...args}>
      <Textarea id={args.id} placeholder="シナリオの概要を入力" />
    </FormField>
  ),
};

/**
 * エラー表示
 */
export const WithError: Story = {
  name: 'エラーあり',
  args: {
    label: 'シナリオ名',
    id: 'name',
    required: true,
    error: { message: 'シナリオ名は必須です' },
    children: null,
  },
  render: (args) => (
    <FormField {...args}>
      <Input id={args.id} placeholder="シナリオ名を入力" />
    </FormField>
  ),
};

/**
 * グループ入力（fieldset/legend使用）
 * idを指定しない場合、fieldset/legendでラップされる
 */
export const FieldGroup: Story = {
  name: '入力のグループ',
  args: {
    label: 'システム',
    required: true,
    children: null,
  },
  render: (args) => (
    <FormField {...args}>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <Chip label="クトゥルフ神話TRPG" selected />
        <Chip label="エモクロアTRPG" />
        <Chip label="ダブルクロス" />
      </div>
    </FormField>
  ),
};

/**
 * グループ入力（エラーあり）
 */
export const FieldGroupWithError: Story = {
  name: '入力のグループ・エラーあり',
  args: {
    label: 'システム',
    required: true,
    error: { message: 'システムを選択してください' },
    children: null,
  },
  render: (args) => (
    <FormField {...args}>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <Chip label="クトゥルフ神話TRPG" />
        <Chip label="エモクロアTRPG" />
        <Chip label="ダブルクロス" />
      </div>
    </FormField>
  ),
};

export const ScreenReaderLegend: Story = {
  name: '読み上げ専用の見出し',
  ...FieldGroup,
  args: { ...FieldGroup.args, hideLegend: true },
};

/**
 * ヒント付きフィールド
 */
export const WithHint: Story = {
  name: '補足つき',
  args: {
    label: 'サムネイルURL',
    id: 'thumbnailUrl',
    hint: 'HTTPS形式のURLを入力してください',
    children: null,
  },
  render: (args) => (
    <FormField {...args}>
      <Input
        id={args.id}
        type="url"
        placeholder="https://example.com/image.jpg"
      />
    </FormField>
  ),
};
