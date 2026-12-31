import { mocked } from 'storybook/test';

import { RetryRecovers } from '../../../../../../../.storybook/components/RetryRecovers';
import { waitForMockAction } from '../../../../../../../.storybook/mocks/actionDelay';
import {
  mockCreatedTemplate,
  mockSelectableTemplate,
} from '../../__mocks__/channelTemplateMocks';
import { updateSessionChannelTemplateAction } from '../../actions';
import { CHANNEL_TEMPLATE_FAILED_MESSAGE } from '../../messages';
import { ChannelTemplateSection } from './ChannelTemplateSection';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/ChannelTemplateSection',
  component: ChannelTemplateSection,
  parameters: { nextjs: { appDirectory: true } },
  args: {
    sessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
    template: mockSelectableTemplate,
  },
  decorators: [
    (Story) => (
      <AuthPromptProvider>
        <BrowsePanel layout="detail">
          <Story />
        </BrowsePanel>
        <SystemMessage />
      </AuthPromptProvider>
    ),
  ],
} satisfies Meta<typeof ChannelTemplateSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const OthersTemplate: Story = {
  name: 'ほかの主催者のテンプレート',
  args: {
    template: {
      ...mockSelectableTemplate,
      templateId: '01J00000000000000000000009',
      othersTemplate: {
        templateId: '01J00000000000000000000009',
        name: '密談多めの卓',
        ownerName: 'ミナ',
      },
    },
  },
};

export const Created: Story = {
  name: '作成済み',
  args: { template: mockCreatedTemplate },
};

export const LoadFailed: Story = {
  name: '取得失敗',
  args: { template: { status: 'unavailable' } },
  render: (args) => (
    <RetryRecovers
      failed={<ChannelTemplateSection {...args} />}
      recovered={<ChannelTemplateSection {...meta.args} />}
    />
  ),
};

/** どれを選んでも、元の構成に戻って失敗を知らせる。 */
export const SaveFailed: Story = {
  name: '変更に失敗',
  beforeEach: () => {
    mocked(updateSessionChannelTemplateAction).mockImplementation(async () => {
      await waitForMockAction();
      return err({ message: CHANNEL_TEMPLATE_FAILED_MESSAGE });
    });
  },
};
