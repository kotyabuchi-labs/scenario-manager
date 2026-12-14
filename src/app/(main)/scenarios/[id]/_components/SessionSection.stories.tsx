import { useState } from 'react';
import { isNil } from 'ramda';

import {
  scenarioFixture,
  sessionFixtures,
} from './ScenarioDetailPanel/fixtures';
import { SessionSection } from './SessionSection';

import { AuthPromptDialog } from '@/components/blocks/AuthPrompt';
import { AuthPromptContext } from '@/components/blocks/AuthPrompt/authPromptContext';

import type { Meta, StoryObj } from '@storybook/react';
import type { AuthPromptRequest } from '@/components/blocks/AuthPrompt/authPromptContext';

const [upcomingSession, unscheduledSession, pastSession] = sessionFixtures;
if (isNil(upcomingSession) || isNil(unscheduledSession) || isNil(pastSession)) {
  throw new Error('今後・日程未定・過去のセッション例が必要です');
}

const meta = {
  title: 'Pages/Scenarios/詳細/Components/SessionSection',
  component: SessionSection,
  parameters: { layout: 'padded' },
  args: {
    headingId: 'session-section-story-heading',
    scenarioId: scenarioFixture.scenarioId,
    sessions: [upcomingSession, pastSession],
    isLoggedIn: true,
    now: new Date('2026-12-01T00:00:00+09:00'),
  },
  render: (args, { id }) => {
    const headingId = `${args.headingId}-${id}`;
    return (
      <section aria-labelledby={headingId}>
        <SessionSection {...args} headingId={headingId} />
      </section>
    );
  },
} satisfies Meta<typeof SessionSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '今後と過去の日程' };

export const Empty: Story = {
  name: 'セッションなし',
  args: { sessions: [] },
};

export const Unscheduled: Story = {
  name: '日程未定',
  args: { sessions: [unscheduledSession] },
};

export const LongSessionName: Story = {
  name: '長い卓名',
  args: {
    sessions: [
      {
        ...upcomingSession,
        sessionName:
          'はじめての海辺の町の探索会、失踪事件の手がかりを探す夜のセッション',
      },
    ],
  },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const LoggedOut: Story = {
  name: '未ログイン',
  args: { sessions: [], isLoggedIn: false },
  decorators: [
    function PreviewAuthPrompt(Story) {
      const [request, setRequest] = useState<AuthPromptRequest | null>(null);
      return (
        <AuthPromptContext value={setRequest}>
          <Story />
          <AuthPromptDialog
            open={!isNil(request)}
            request={request}
            onClose={() => setRequest(null)}
            onContinue={() => setRequest(null)}
          />
        </AuthPromptContext>
      );
    },
  ],
};
