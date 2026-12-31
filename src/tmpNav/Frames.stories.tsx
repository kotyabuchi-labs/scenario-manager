import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { BottomNav } from '@/components/blocks/BottomNav';
import { AuthProvider } from '@/context';

import type { Meta, StoryObj } from '@storybook/react';

const Frame = () => (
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
      <div style={{ minHeight: 1600, background: '#e9edea' }}>
        <BottomNav />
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

const at = (pathname: string): Story => ({
  parameters: { nextjs: { appDirectory: true, navigation: { pathname } } },
});

export const NewHome = at('/home');
export const NewScenario = at('/scenarios');
export const NewSession = at('/sessions');
export const NewRecruit = at('/recruitments');
export const NewNone = at('/profile');
