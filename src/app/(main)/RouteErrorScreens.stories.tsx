import { useState } from 'react';

import RecruitmentError from './recruitments/error';
import SessionError from './sessions/error';
import UserError from './users/[id]/error';

import type { Meta, StoryObj } from '@storybook/react';

const routeError = new Error('Storybookでエラー画面を表示するためのデータ');

const RouteErrorScreens = () => {
  const [recruitmentResets, setRecruitmentResets] = useState(0);
  const [sessionResets, setSessionResets] = useState(0);
  const [userResets, setUserResets] = useState(0);

  return (
    <main>
      <section aria-label="募集" data-reset-count={recruitmentResets}>
        <RecruitmentError
          error={routeError}
          reset={() => setRecruitmentResets((count) => count + 1)}
        />
      </section>
      <section aria-label="セッション" data-reset-count={sessionResets}>
        <SessionError
          error={routeError}
          reset={() => setSessionResets((count) => count + 1)}
        />
      </section>
      <section aria-label="公開プロフィール" data-reset-count={userResets}>
        <UserError
          error={routeError}
          reset={() => setUserResets((count) => count + 1)}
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
