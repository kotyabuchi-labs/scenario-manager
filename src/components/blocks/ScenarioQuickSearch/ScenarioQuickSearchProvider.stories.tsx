import { useState } from 'react';

import { MoveTracker } from '../../../../.storybook/components/MoveTracker';
import { PageStoryFrame } from '../../../../.storybook/components/PageStoryFrame';
import { mockQuickSearch } from '../../../../.storybook/mocks/scenarioQuickSearch';
import { ScenarioQuickSearchProvider } from './ScenarioQuickSearchProvider';

import { LeaveGuard } from '@/components/blocks/LeaveGuard';

import type { Meta, StoryObj } from '@storybook/react';

/** 書いた内容を保存していない間、離れる前に確認する画面。 */
const EditingPage = () => {
  const [memo, setMemo] = useState('');
  return (
    <>
      <h1>メモの編集</h1>
      <label>
        メモ
        <input value={memo} onChange={(event) => setMemo(event.target.value)} />
      </label>
      <LeaveGuard isDirty={memo !== ''} />
    </>
  );
};

/** アプリの外枠がこの部品を1つ置いているので、外枠ごと表示する。 */
const meta = {
  title: 'Blocks/ScenarioQuickSearchProvider',
  component: ScenarioQuickSearchProvider,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions' } },
  },
  beforeEach: () => mockQuickSearch(),
  render: () => (
    <MoveTracker>
      <PageStoryFrame>
        <EditingPage />
      </PageStoryFrame>
    </MoveTracker>
  ),
} satisfies Meta<typeof ScenarioQuickSearchProvider>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Ctrl+K（Mac は ⌘K）か、右下のメニューの「シナリオ検索」で開く。 */
export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
