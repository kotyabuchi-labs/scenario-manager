import { useState } from 'react';

import ProfileError from './profile/error';
import RecruitmentError from './recruitments/error';
import SessionError from './sessions/error';
import UserError from './users/[id]/error';

import type { Meta, StoryObj } from '@storybook/react';

const routeError = new Error('Storybookでエラー画面を表示するためのデータ');

const RouteErrorScreens = () => {
  const [profileRetries, setProfileRetries] = useState(0);
  const [recruitmentRetries, setRecruitmentRetries] = useState(0);
  const [sessionRetries, setSessionRetries] = useState(0);
  const [userRetries, setUserRetries] = useState(0);

  return (
    <main>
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
