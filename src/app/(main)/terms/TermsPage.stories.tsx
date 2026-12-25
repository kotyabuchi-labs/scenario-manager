import { PageStoryFrame } from '../../../../.storybook/components/PageStoryFrame';
import { TermsContent } from './_components/TermsContent';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Terms/利用規約',
  component: TermsContent,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/terms' } },
  },
  decorators: [
    (Story, { parameters }) => (
      <PageStoryFrame {...(parameters.isGuest === true ? { user: null } : {})}>
        <Story />
      </PageStoryFrame>
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof TermsContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: 'ログイン済み' };

export const Guest: Story = {
  name: '未ログイン',
  parameters: { isGuest: true },
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const GuestMobile: Story = {
  ...Guest,
  ...Mobile,
  name: '未ログイン（スマホ）',
};
