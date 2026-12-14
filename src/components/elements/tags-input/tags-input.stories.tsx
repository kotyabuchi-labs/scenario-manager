import { useState } from 'react';

import { TagsInput } from './tags-input';

import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/TagsInput',
  component: TagsInput,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
} satisfies Meta<typeof TagsInput>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * デフォルト
 */
export const Default: Story = {
  name: '既定',
  args: {
    label: 'Tags',
    placeholder: 'タグを追加...',
  },
};

/**
 * タグあり
 */
export const WithTags: Story = {
  name: 'タグあり',
  args: {
    label: 'Tags',
    defaultValue: ['ホラー', '探索'],
  },
};

/**
 * 必須
 */
export const Required: Story = {
  name: '必須',
  args: {
    label: 'Tags',
    required: true,
  },
};

/**
 * 無効
 */
export const Disabled: Story = {
  name: '無効',
  args: {
    label: 'Tags',
    defaultValue: ['ホラー', '探索'],
    disabled: true,
  },
};

/**
 * エラー
 */
export const WithError: Story = {
  name: 'エラーあり',
  args: {
    label: 'Tags',
    error: 'タグを1つ以上入力してください',
  },
};

/**
 * サジェストあり
 */
export const WithSuggestions: Story = {
  name: '候補つき',
  args: {
    label: 'Tags',
    suggestions: ['ホラー', '探索', '探偵', '謎解き', 'ファンタジー', 'SF'],
  },
};

/**
 * 最大タグ数制限
 */
export const MaxTags: Story = {
  name: 'タグの上限',
  args: {
    label: 'Tags',
    defaultValue: ['ホラー', '探索'],
    maxTags: 3,
  },
};

/**
 * インタラクティブ
 */
export const Interactive: Story = {
  name: '操作できる',
  render: () => {
    const [tags, setTags] = useState<string[]>(['ホラー']);
    return (
      <div>
        <TagsInput
          label="Tags"
          value={tags}
          onValueChange={(details) => setTags(details.value)}
          suggestions={[
            'ホラー',
            '探索',
            '探偵',
            '謎解き',
            'ファンタジー',
            'SF',
          ]}
        />
        <p className={css({ mt: '4', fontSize: 'sm', color: 'gray.500' })}>
          選択中: {tags.join(', ') || 'なし'}
        </p>
      </div>
    );
  },
};
