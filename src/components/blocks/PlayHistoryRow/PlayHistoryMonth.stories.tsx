import { PlayHistoryMonth } from './PlayHistoryMonth';
import { PlayHistoryMonths } from './PlayHistoryMonths';
import { PlayHistoryRow } from './PlayHistoryRow';

import type { Meta, StoryObj } from '@storybook/react';
import type { Route } from 'next';

const meta = {
  title: 'Blocks/PlayHistoryMonth',
  component: PlayHistoryMonth,
  args: {
    heading: '2026年11月',
    headingLevel: 'h2',
    children: (
      <>
        <PlayHistoryRow
          href={'/sessions/train-session' as Route}
          date="2026-11-22"
          systemName="クトゥルフ神話TRPG"
          title="廃線ラストトレイン卓"
          participants={[{ userId: 'first', nickname: 'あかね', image: null }]}
          durationMinutes={300}
          roleLabel="GM"
          sessionPhase="COMPLETED"
        />
        <PlayHistoryRow
          href={'/sessions/library-session' as Route}
          date="2026-11-08"
          systemName="エモクロアTRPG"
          title="雨音の図書館"
          participants={[]}
          durationMinutes={null}
          roleLabel="PL"
          sessionPhase="CANCELLED"
        />
      </>
    ),
  },
  decorators: [
    (Story) => (
      <PlayHistoryMonths>
        <Story />
      </PlayHistoryMonths>
    ),
  ],
} satisfies Meta<typeof PlayHistoryMonth>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Subheading: Story = {
  name: '小見出し',
  args: { headingLevel: 'h3' },
};
