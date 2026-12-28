import {
  createPublicSession,
  createScenarioSystem,
} from '../../../sessions/__mocks__/sessionMocks';
import { DEFAULT_PUBLIC_PHASES } from '../../../sessions/searchParams';
import { RecruitmentCompactList } from './RecruitmentCompactList';

import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const systems = [
  createScenarioSystem(),
  createScenarioSystem({ systemId: 'emoklore', name: 'エモクロアTRPG' }),
];
const featuredSession = createPublicSession({
  sessionName: '月蝕の灯台守 新規PL募集',
  scheduleDate: '2026-12-13',
});
const sessions = [
  featuredSession,
  createPublicSession({
    gameSessionId: '01HSESSION0000000000000002',
    sessionName: '最終列車の乗客名簿',
    systemName: 'エモクロアTRPG',
    scheduleDate: '2026-12-20',
    remainingSeatCount: 3,
  }),
  createPublicSession({
    gameSessionId: '01HSESSION0000000000000003',
    sessionName: '夜鳴きの街 オープンキャンペーン',
    remainingSeatCount: 0,
  }),
];
const filters = {
  systems,
  isLoggedIn: true,
  values: {
    q: '',
    phases: DEFAULT_PUBLIC_PHASES,
    systems: [],
    following: false,
  },
  onChange: () => true,
};

const meta = {
  title: 'Pages/Recruitments/詳細/Components/RecruitmentCompactList',
  component: RecruitmentCompactList,
  decorators: [
    (Story) => (
      <div className={css({ w: 'sidePanelWidth', maxW: 'full' })}>
        <Story />
      </div>
    ),
  ],
  args: {
    sessions,
    listQuery: '',
    filters,
    publicSort: 'date_asc',
    totalCount: sessions.length,
  },
} satisfies Meta<typeof RecruitmentCompactList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Filtered: Story = {
  name: '条件あり',
  args: {
    sessions: sessions.slice(0, 2),
    listQuery: '?dateFrom=2026-12-01',
    filters: {
      ...filters,
      values: { ...filters.values, dateFrom: '2026-12-01' },
    },
    totalCount: 2,
  },
};

export const Selected: Story = {
  name: '選択中',
  args: { selectedSessionId: featuredSession.gameSessionId },
};

export const Empty: Story = {
  name: '0件',
  args: { sessions: [], totalCount: 0 },
};

export const InvalidSearch: Story = {
  name: '受け付けられない条件',
  args: { sessions: [], totalCount: undefined, isInvalidSearch: true },
};

export const Loading: Story = {
  name: '読み込み中',
  args: {
    sessions: [],
    totalCount: 0,
    isLoading: true,
    isInitialLoading: true,
  },
};

export const FilterOpen: Story = {
  name: '絞り込みを開いた状態',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: '絞り込み' }));
  },
};
