import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';

import { HistorySidePanel } from './HistorySidePanel';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { HistorySidePanelProps } from './HistorySidePanel';

const meta = {
  title: 'Pages/Sessions/履歴/Components/HistorySidePanel',
  component: HistorySidePanel,
  parameters: {
    layout: 'padded',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/sessions/history' },
    },
  },
  args: {
    groupCounts: { all: 7, scheduled: 4, adjusting: 2, recruiting: 1 },
    filters: { roles: [], statuses: [], systems: [] },
    facets: {
      roles: { keeper: 3, player: 5, spectator: 1 },
      statuses: { completed: 8, cancelled: 1 },
      systems: [
        { systemId: 'coc', name: 'クトゥルフ神話TRPG', count: 6 },
        { systemId: 'sw', name: 'ソード・ワールド2.5', count: 3 },
      ],
    },
    onFiltersChange: fn(),
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs<HistorySidePanelProps>();

    return (
      <div className={styles.historySidePanel_storyFrame}>
        <HistorySidePanel
          {...args}
          onFiltersChange={(filters) => {
            args.onFiltersChange(filters);
            updateArgs({ filters });
          }}
        />
      </div>
    );
  },
} satisfies Meta<typeof HistorySidePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Sheet: Story = {
  name: 'シート内',
  args: {
    variant: 'sheet',
    filters: { roles: ['keeper'], statuses: [], systems: [] },
    onNavigate: fn(),
  },
};
