import { useArgs } from 'storybook/preview-api';

import { DEFAULT_FEEDBACK_FILTERS } from '../../searchParams';
import { FeedbackFilters, type FeedbackFiltersProps } from './FeedbackFilters';

import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const previewColumn = css({ w: 'sidePanelWidth', maxW: 'full' });

const meta = {
  title: 'Pages/Feedback/一覧/Components/FeedbackFilters',
  component: FeedbackFilters,
  parameters: { layout: 'centered' },
  args: {
    values: DEFAULT_FEEDBACK_FILTERS,
    counts: {
      byCategory: { BUG: 5, FEATURE: 8, UI_UX: 3, OTHER: 2 },
      byStatus: {
        NEW: 6,
        TRIAGED: 3,
        PLANNED: 2,
        IN_PROGRESS: 2,
        DONE: 4,
        WONT_FIX: 1,
        DUPLICATE: 0,
      },
      total: 18,
    },
    onChange: () => {},
    onClear: () => {},
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs<FeedbackFiltersProps>();
    return (
      <div className={previewColumn}>
        <FeedbackFilters
          {...args}
          onChange={(update) => {
            args.onChange(update);
            updateArgs({ values: { ...args.values, ...update } });
          }}
          onClear={() => {
            args.onClear();
            updateArgs({ values: DEFAULT_FEEDBACK_FILTERS });
          }}
        />
      </div>
    );
  },
} satisfies Meta<typeof FeedbackFilters>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithFilters: Story = {
  name: '条件あり',
  args: {
    values: {
      ...DEFAULT_FEEDBACK_FILTERS,
      category: 'FEATURE',
      mine: true,
      statuses: ['IN_PROGRESS', 'DONE'],
    },
  },
};

export const WithoutCounts: Story = {
  name: '件数を取得できない',
  args: { counts: null },
};

export const Sheet: Story = {
  name: 'シート内',
  args: { ...WithFilters.args, variant: 'sheet' },
};
