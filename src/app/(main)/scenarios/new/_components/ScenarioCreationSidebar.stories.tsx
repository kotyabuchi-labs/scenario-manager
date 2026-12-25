import { ScenarioCreationSidebar } from './ScenarioCreationSidebar';
import { CREATE_FORM_TEXTS, EDIT_FORM_TEXTS } from './scenarioFormTexts';

import { creationLayout } from '@/components/blocks/CreationLayout';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/作成/Components/ScenarioCreationSidebar',
  component: ScenarioCreationSidebar,
  parameters: { nextjs: { appDirectory: true } },
  args: {
    scrollViewportRef: { current: null },
    isBasicComplete: false,
    texts: CREATE_FORM_TEXTS,
    backHref: '/scenarios',
  },
  decorators: [
    (Story) => (
      <div className={creationLayout.creationShell}>
        <div className={creationLayout.creationGrid}>
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof ScenarioCreationSidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const BasicComplete: Story = {
  name: '必須項目を入力済み',
  args: { isBasicComplete: true },
};

export const Edit: Story = {
  name: '編集',
  args: {
    isBasicComplete: true,
    texts: EDIT_FORM_TEXTS,
    backHref: '/scenarios',
  },
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
