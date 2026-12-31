import { OldBottomNav } from './OldBottomNav';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { BottomNav } from '@/components/blocks/BottomNav';
import { AuthProvider } from '@/context';

import type { Meta, StoryObj } from '@storybook/react';
import type { CSSProperties } from 'react';

const OLD_VARS = {
  '--mobile-bottom-nav-bar-height': '68px',
  '--mobile-bottom-nav-gap': '20px',
} as CSSProperties;

const Frame = ({ old }: { old: boolean }) => (
  <AuthProvider
    initialUser={{
      userId: 'u_1',
      userName: 'haruka',
      discordId: 'd_1',
      nickname: 'はるか',
      avatar: null,
      role: 'MEMBER',
    }}
    initialDiscordMeta={null}
  >
    <AuthPromptProvider>
      <div
        style={{
          minHeight: 1600,
          background: '#e9edea',
          ...(old ? OLD_VARS : {}),
        }}
      >
        {old ? <OldBottomNav /> : <BottomNav />}
      </div>
    </AuthPromptProvider>
  </AuthProvider>
);

const meta = {
  title: 'Tmp/Frames',
  component: Frame,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Frame>;
export default meta;
type Story = StoryObj<typeof meta>;

const at = (old: boolean, pathname: string): Story => ({
  args: { old },
  parameters: { nextjs: { appDirectory: true, navigation: { pathname } } },
});

export const OldHome = at(true, '/home');
export const OldScenario = at(true, '/scenarios');
export const OldSession = at(true, '/sessions');
export const OldRecruit = at(true, '/recruitments');
export const OldNone = at(true, '/profile');
export const NewHome = at(false, '/home');
export const NewScenario = at(false, '/scenarios');
export const NewSession = at(false, '/sessions');
export const NewRecruit = at(false, '/recruitments');
export const NewNone = at(false, '/profile');
