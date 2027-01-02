import { useState } from 'react';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';

import FeedbackDeletionsError from './(moderation)/feedback/deletions/error';
import FeedbackError from './feedback/[id]/error';
import ProfileError from './profile/error';
import RecruitmentError from './recruitments/error';
import { ScenarioMasterError } from './scenarios/_components/ScenarioMasterError';
import ScenarioError from './scenarios/(browse)/[id]/error.spa';
import ScenarioEditError from './scenarios/[id]/edit/error';
import ScenarioNewError from './scenarios/new/error';
import SessionError from './sessions/error';
import ChannelTemplatesError from './settings/channel-templates/error';
import SettingsError from './settings/error';
import UserError from './users/[id]/error';

import RootError from '@/app/error.spa';
import { ViewerUnavailablePage } from '@/components/blocks/ViewerUnavailable';

import type { Meta, StoryObj } from '@storybook/react';
import type { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';

const routeError = new Error('Storybookでエラー画面を表示するためのデータ');

const noop = () => {};

const RouteErrorScreens = () => {
  const [channelTemplatesRetries, setChannelTemplatesRetries] = useState(0);
  const [createPageRetries, setCreatePageRetries] = useState(0);
  const [feedbackDeletionsRetries, setFeedbackDeletionsRetries] = useState(0);
  const [feedbackRetries, setFeedbackRetries] = useState(0);
  const [profileRetries, setProfileRetries] = useState(0);
  const [recruitmentRetries, setRecruitmentRetries] = useState(0);
  const [rootRetries, setRootRetries] = useState(0);
  const [scenarioRetries, setScenarioRetries] = useState(0);
  const [scenarioEditRetries, setScenarioEditRetries] = useState(0);
  const [scenarioListRetries, setScenarioListRetries] = useState(0);
  const [scenarioNewRetries, setScenarioNewRetries] = useState(0);
  const [sessionRetries, setSessionRetries] = useState(0);
  const [settingsRetries, setSettingsRetries] = useState(0);
  const [userRetries, setUserRetries] = useState(0);

  // 作成ページとシナリオの一覧は error.tsx ではなく画面の中身として出すので、押すとルーターで取り直す
  const routerOf = (refresh: () => void): AppRouterInstance => ({
    bfcacheId: 'storybook',
    back: noop,
    forward: noop,
    prefetch: noop,
    push: noop,
    replace: noop,
    refresh,
  });

  return (
    <main>
      <section aria-label="どの画面にも共通" data-retry-count={rootRetries}>
        <RootError retry={async () => setRootRetries((count) => count + 1)} />
      </section>
      <section aria-label="募集" data-retry-count={recruitmentRetries}>
        <RecruitmentError
          error={routeError}
          retry={() => setRecruitmentRetries((count) => count + 1)}
        />
      </section>
      <section aria-label="セッション" data-retry-count={sessionRetries}>
        <SessionError
          error={routeError}
          retry={() => setSessionRetries((count) => count + 1)}
        />
      </section>
      <section aria-label="公開プロフィール" data-retry-count={userRetries}>
        <UserError
          error={routeError}
          retry={() => setUserRetries((count) => count + 1)}
        />
      </section>
      <section aria-label="プロフィール設定" data-retry-count={profileRetries}>
        <ProfileError
          error={routeError}
          retry={() => setProfileRetries((count) => count + 1)}
        />
      </section>
      <section aria-label="アプリ設定" data-retry-count={settingsRetries}>
        <SettingsError
          error={routeError}
          retry={() => setSettingsRetries((count) => count + 1)}
        />
      </section>
      <section
        aria-label="チャンネル構成"
        data-retry-count={channelTemplatesRetries}
      >
        <ChannelTemplatesError
          error={routeError}
          retry={() => setChannelTemplatesRetries((count) => count + 1)}
        />
      </section>
      <section aria-label="シナリオの詳細" data-retry-count={scenarioRetries}>
        <ScenarioError
          error={routeError}
          retry={() => setScenarioRetries((count) => count + 1)}
        />
      </section>
      <section
        aria-label="シナリオの登録"
        data-retry-count={scenarioNewRetries}
      >
        <ScenarioNewError
          error={routeError}
          retry={() => setScenarioNewRetries((count) => count + 1)}
        />
      </section>
      <section
        aria-label="シナリオの編集"
        data-retry-count={scenarioEditRetries}
      >
        <ScenarioEditError
          error={routeError}
          retry={() => setScenarioEditRetries((count) => count + 1)}
        />
      </section>
      <section
        aria-label="フィードバック詳細"
        data-retry-count={feedbackRetries}
      >
        <FeedbackError
          error={routeError}
          retry={() => setFeedbackRetries((count) => count + 1)}
        />
      </section>
      <section
        aria-label="削除の記録"
        data-retry-count={feedbackDeletionsRetries}
      >
        <FeedbackDeletionsError
          error={routeError}
          retry={() => setFeedbackDeletionsRetries((count) => count + 1)}
        />
      </section>
      <section aria-label="作成ページ" data-retry-count={createPageRetries}>
        <AppRouterContext
          value={routerOf(() => setCreatePageRetries((count) => count + 1))}
        >
          <ViewerUnavailablePage title="シナリオ登録" />
        </AppRouterContext>
      </section>
      <section
        aria-label="シナリオの一覧"
        data-retry-count={scenarioListRetries}
      >
        <AppRouterContext
          value={routerOf(() => setScenarioListRetries((count) => count + 1))}
        >
          <ScenarioMasterError />
        </AppRouterContext>
      </section>
    </main>
  );
};

const meta = {
  title: 'Pages/Route Errors',
  component: RouteErrorScreens,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof RouteErrorScreens>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Retry: Story = { name: '再試行' };
