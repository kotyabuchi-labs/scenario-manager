import { fn, mocked, screen } from 'storybook/test';

import { CreationFlowPreview } from '../../../../../../../.storybook/components/CreationFlowPreview';
import { DeletionFlowPreview } from '../../../../../../../.storybook/components/DeletionFlowPreview';
import { RetryRecovers } from '../../../../../../../.storybook/components/RetryRecovers';
import { waitForMockAction } from '../../../../../../../.storybook/mocks/actionDelay';
import {
  mockChannelGuilds,
  mockCreatedTemplate,
  mockCreatingTemplate,
  mockSelectableTemplate,
  mockUnlinkedParticipants,
} from '../../__mocks__/channelTemplateMocks';
import {
  createSessionChannelsAction,
  findMissingMembersAction,
  getChannelProgressAction,
  requestChannelDeletionAction,
  updateSessionChannelTemplateAction,
} from '../../actions';
import {
  BOT_PERMISSIONS_SHORT_MESSAGE,
  CHANNEL_TEMPLATE_FAILED_MESSAGE,
  CHANNELS_NOT_DELETED_MESSAGE,
} from '../../messages';
import { ChannelTemplateSection } from './ChannelTemplateSection';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { err, ok } from '@/types/result';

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
    onCreationStarted: fn(),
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

/** 開催前か進行中のセッションに、Discord を連携していない参加者がいる。 */
export const Unlinked: Story = {
  name: 'Discord未連携の参加者がいる',
  args: {
    template: {
      ...mockSelectableTemplate,
      unlinkedParticipants: mockUnlinkedParticipants,
    },
  },
};

export const UnlinkedMobile: Story = {
  ...Unlinked,
  name: 'Discord未連携の参加者がいる（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const CreatedUnlinked: Story = {
  name: '作成済みで、Discord未連携の参加者がいる',
  args: {
    template: {
      ...mockCreatedTemplate,
      unlinkedParticipants: mockUnlinkedParticipants.slice(0, 1),
    },
  },
};

export const Creating: Story = {
  name: '作成中',
  args: { template: mockCreatingTemplate },
  beforeEach: () => {
    mocked(getChannelProgressAction).mockResolvedValue(ok('creating'));
  },
};

export const CreatingMobile: Story = {
  ...Creating,
  name: '作成中（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

/** 作成先を選んでから、作り終わって「作成済み」に変わるまで。 */
export const CreationFlow: Story = {
  name: '作成の流れ',
  render: (args) => <CreationFlowPreview {...args} />,
};

/** サーバーに参加していない人と、Discord を連携していない人がいる。 */
export const CreationFlowWithMissing: Story = {
  ...CreationFlow,
  name: '作成の流れ（入れない人がいる）',
  beforeEach: () => {
    mocked(findMissingMembersAction).mockImplementation(async () => {
      await waitForMockAction();
      return ok({ notInGuild: ['ミナト', 'しおり'], notLinked: ['灯台守'] });
    });
  },
};

/** 作成中に閉じると、あとから失敗を節の中で知らせる。 */
export const CreationRejected: Story = {
  name: '作成がBotの権限で失敗する',
  beforeEach: () => {
    mocked(createSessionChannelsAction).mockImplementation(async () => {
      await waitForMockAction();
      return err({
        message: BOT_PERMISSIONS_SHORT_MESSAGE,
        botPermissions: {
          missing: ['ロールの管理', '接続'],
          botInvite: mockChannelGuilds.botInvite,
        },
      });
    });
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
    await canvas.findByRole('button', { name: /^(チャンネル|残り)を削除$/ }),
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
      return err({ message: CHANNELS_NOT_DELETED_MESSAGE });
    });
  },
};

/** 裏で頼み直しても返事が届かず、頼めたか分からない。 */
export const DeletionUnconfirmed: Story = {
  name: '削除できたか確認できない',
  args: { template: mockCreatedTemplate },
  beforeEach: () => {
    mocked(requestChannelDeletionAction).mockImplementation(async () => {
      await waitForMockAction();
      throw new Error('通信が途切れた');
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
