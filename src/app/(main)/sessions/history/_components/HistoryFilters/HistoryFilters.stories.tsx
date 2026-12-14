import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';

import { HistoryFilters } from './HistoryFilters';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { HistoryFiltersProps } from './HistoryFilters';

const facets = {
  roles: { keeper: 5, player: 8, spectator: 0 },
  statuses: { completed: 12, cancelled: 1 },
  systems: [
    { systemId: 'coc', name: 'クトゥルフ神話TRPG', count: 8 },
    { systemId: 'sw', name: 'ソード・ワールド2.5', count: 3 },
    { systemId: 'dx', name: 'ダブルクロス The 3rd Edition', count: 2 },
  ],
} satisfies NonNullable<HistoryFiltersProps['facets']>;

const meta = {
  title: 'Pages/Sessions/履歴/Components/HistoryFilters',
  component: HistoryFilters,
  parameters: { layout: 'padded' },
  args: {
    value: { roles: [], statuses: [], systems: [] },
    onChange: fn(),
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs<HistoryFiltersProps>();

    return (
      <div className={styles.historyFilters_storyFrame}>
        <HistoryFilters
          {...args}
          onChange={(value) => {
            args.onChange(value);
            updateArgs({ value });
          }}
        />
      </div>
    );
  },
} satisfies Meta<typeof HistoryFilters>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  args: { facets },
};

export const WithoutCounts: Story = { name: '件数なし' };

export const Selected: Story = {
  name: '選択中',
  args: {
    facets,
    value: {
      roles: ['player', 'spectator'],
      statuses: ['completed'],
      systems: ['coc'],
    },
  },
};

export const ManySystems: Story = {
  name: 'システムが多い',
  args: {
    facets: {
      ...facets,
      roles: { keeper: 8, player: 8, spectator: 2 },
      statuses: { completed: 16, cancelled: 2 },
      systems: [
        ...facets.systems,
        { systemId: 'insane', name: 'インセイン', count: 1 },
        { systemId: 'emoklore', name: 'エモクロアTRPG', count: 1 },
        { systemId: 'shino', name: 'シノビガミ', count: 1 },
        { systemId: 'stellar', name: 'ステラナイツ', count: 1 },
        { systemId: 'mglg', name: 'マギカロギア', count: 1 },
      ],
    },
  },
};
