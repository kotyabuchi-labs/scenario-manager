import { Dialog } from '@ark-ui/react/dialog';
import { fn } from 'storybook/test';

import { createScenarioSystem } from '../../../sessions/__mocks__/sessionMocks';
import { DEFAULT_SEARCH_FORM_VALUES } from '../RecruitmentFilters/schema';
import { RecruitmentFilterDialog } from './RecruitmentFilterDialog';

import { SearchQueryLengthAlert } from '@/components/blocks/SearchQueryLengthAlert';
import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const pane = css({
  position: 'relative',
  w: 'sidePanelWidth',
  maxW: 'full',
  h: 'desktopContentHeight',
});

const meta = {
  title: 'Pages/Recruitments/詳細/Components/RecruitmentFilterDialog',
  component: RecruitmentFilterDialog,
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
    systems: [
      createScenarioSystem(),
      createScenarioSystem({ systemId: 'emoklore', name: 'エモクロアTRPG' }),
      createScenarioSystem({ systemId: 'shinobigami', name: 'シノビガミ' }),
    ],
    isLoggedIn: true,
    values: DEFAULT_SEARCH_FORM_VALUES,
    totalCount: 12,
    queryLengthAlert: null,
    onApply: fn(),
    onClose: fn(),
  },
} satisfies Meta<typeof RecruitmentFilterDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithFilters: Story = {
  name: '条件あり',
  args: {
    values: {
      systems: ['emoklore'],
      phases: ['RECRUITING'],
      dateFrom: '2026-12-01',
      dateTo: '2026-12-20',
      following: true,
      q: '灯台',
    },
    totalCount: 2,
  },
};

export const InvalidDateRange: Story = {
  name: '範囲エラー',
  args: {
    values: { ...DEFAULT_SEARCH_FORM_VALUES, dateTo: '2026-12-01' },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: '12件を表示' }));
    await canvas.findByRole('alert');
  },
};

export const QueryTooLong: Story = {
  name: '条件が多すぎる',
  args: { queryLengthAlert: <SearchQueryLengthAlert failureId={1} /> },
};
