import { useArgs } from 'storybook/preview-api';

import {
  RecruitmentFilters,
  type RecruitmentFiltersProps,
} from './RecruitmentFilters';

import { PUBLIC_SEARCH_PHASES } from '@/app/(main)/sessions/publicSearchPhases';
import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';
import type { SearchFormValues } from './schema';

const defaultValues: SearchFormValues = {
  systems: [],
  phases: [...PUBLIC_SEARCH_PHASES],
  dateFrom: '',
  dateTo: '',
  q: '',
};

const previewColumn = css({ w: 'sidePanelWidth', maxW: 'full' });

const meta = {
  title: 'Pages/Recruitments/一覧/Components/RecruitmentFilters',
  component: RecruitmentFilters,
  parameters: { layout: 'centered' },
  args: {
    systems: [
      { systemId: 'coc', name: 'クトゥルフ神話TRPG' },
      { systemId: 'emoklore', name: 'エモクロアTRPG' },
      { systemId: 'mystery', name: 'マーダーミステリー' },
      { systemId: 'shinobigami', name: 'シノビガミ' },
      { systemId: 'double-cross', name: 'ダブルクロス' },
    ],
    values: defaultValues,
    onChange: () => true,
    onClear: () => {},
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs<RecruitmentFiltersProps>();
    return (
      <div className={previewColumn}>
        <RecruitmentFilters
          {...args}
          onChange={(values) => {
            if (!args.onChange(values)) return false;
            updateArgs({ values });
            return true;
          }}
          onClear={() => {
            args.onClear();
            updateArgs({ values: defaultValues });
          }}
        />
      </div>
    );
  },
} satisfies Meta<typeof RecruitmentFilters>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithFilters: Story = {
  name: '条件あり',
  args: {
    values: {
      systems: ['coc', 'shinobigami'],
      phases: ['RECRUITING'],
      dateFrom: '2026-12-01',
      dateTo: '2026-12-20',
      q: '灯台',
    },
  },
};

export const InvalidDateRange: Story = {
  name: '範囲エラー',
  args: {
    values: {
      ...defaultValues,
      dateFrom: '2026-12-20',
      dateTo: '2026-12-01',
    },
  },
};
