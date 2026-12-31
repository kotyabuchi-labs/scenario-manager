import { fn, mocked, screen } from 'storybook/test';

import { DeletionFlowPreview } from '../../../../../../../.storybook/components/DeletionFlowPreview';
import { RetryRecovers } from '../../../../../../../.storybook/components/RetryRecovers';
import { waitForMockAction } from '../../../../../../../.storybook/mocks/actionDelay';
import {
  mockCreatedTemplate,
  mockSelectableTemplate,
} from '../../__mocks__/channelTemplateMocks';
import {
  requestChannelDeletionAction,
  updateSessionChannelTemplateAction,
} from '../../actions';
import {
  CHANNEL_DELETION_FAILED_MESSAGE,
  CHANNEL_TEMPLATE_FAILED_MESSAGE,
} from '../../messages';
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
    sessionName: '深海の図書館',
    isDeleted: false,
    onDeletionRequested: fn(),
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

export const CreatedMobile: Story = {
  name: '作成済み（スマホ）',
  args: { template: mockCreatedTemplate },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Deleting: Story = {
  name: '削除中',
  args: { template: { ...mockCreatedTemplate, isDeleting: true } },
};

export const Deleted: Story = {
  name: '削除したあと',
  args: { isDeleted: true },
};

export const DeletedAfterEnd: Story = {
  name: '終わったセッションで削除したあと',
  args: { template: undefined, isDeleted: true },
};

export const DeletionStopped: Story = {
  name: '一部が残った',
  args: {
    template: {
      ...mockCreatedTemplate,
      channelCount: 3,
      isDeletionFailed: true,
    },
  },
};

export const CategoryRemained: Story = {
  name: 'カテゴリだけが残った',
  args: {
    template: {
      ...mockCreatedTemplate,
      channelCount: 0,
      isDeletionFailed: true,
    },
  },
};

/** 確認を開く。 */
const openDialog: Story['play'] = async ({ canvas, userEvent }) => {
  await userEvent.click(
    await canvas.findByRole('button', { name: 'チャンネルを削除' }),
  );
  await screen.findByRole('alertdialog');
};

export const DeletionDialog: Story = {
  name: '削除の確認',
  args: { template: mockCreatedTemplate },
  play: openDialog,
};

export const DeletionDialogMobile: Story = {
  ...DeletionDialog,
  name: '削除の確認（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const DeletionDialogCategory: Story = {
  ...DeletionDialog,
  name: 'カテゴリだけの削除の確認',
  args: {
    template: {
      ...mockCreatedTemplate,
      channelCount: 0,
      isDeletionFailed: true,
    },
  },
};

/** 確認で実行しても、確認を開いたまま失敗を知らせる。 */
export const DeletionRequestFailed: Story = {
  name: '削除を始められない',
  args: { template: mockCreatedTemplate },
  beforeEach: () => {
    mocked(requestChannelDeletionAction).mockImplementation(async () => {
      await waitForMockAction();
      return err({ message: CHANNEL_DELETION_FAILED_MESSAGE });
    });
  },
};

/** 削除を実行してから、消し終わって構成を選び直せるようになるまで。 */
export const DeletionFlow: Story = {
  name: '削除の流れ',
  args: { template: mockCreatedTemplate },
  render: (args) => <DeletionFlowPreview {...args} />,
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
