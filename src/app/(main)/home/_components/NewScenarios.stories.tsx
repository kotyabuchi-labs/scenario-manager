import { pageStoryUser } from '../../../../../.storybook/components/PageStoryFrame';
import * as styles from '../styles';
import { mockNewScenarios } from './_mocks';
import { NewScenarios } from './NewScenarios';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { AuthProvider } from '@/context';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Home/ホーム/Components/NewScenarios',
  component: NewScenarios,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <BrowsePanel layout="list">
        <div className={styles.mainColumn}>
          <AuthProvider initialUser={pageStoryUser}>
            <Story />
          </AuthProvider>
        </div>
      </BrowsePanel>
    ),
  ],
  args: { scenarios: mockNewScenarios },
} satisfies Meta<typeof NewScenarios>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Empty: Story = {
  name: '新着シナリオなし',
  args: { scenarios: [] },
};

export const LoadError: Story = {
  name: '読み込み失敗',
  args: { scenarios: null },
};
