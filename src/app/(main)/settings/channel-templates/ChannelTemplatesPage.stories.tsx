import { mocked } from 'storybook/test';

import { MoveTracker } from '../../../../../.storybook/components/MoveTracker';
import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../.storybook/components/PageStoryFrame';
import {
  cocTemplate,
  editingCoc,
  fullTemplates,
  openedShareLink,
  templates,
} from './__mocks__/templates';
import { ChannelTemplates } from './_components/ChannelTemplates';
import { saveChannelTemplateAction } from './actions';
import { TEMPLATE_CONFLICT_MESSAGE } from './messages';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成',
  component: ChannelTemplates,
  args: { templates, selection: editingCoc, shareLink: null },
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/settings/channel-templates' },
    },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story) => (
      <PageStoryFrame user={pageStoryUser}>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof ChannelTemplates>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = { name: 'スマホ', globals: mobile };

const sharedCoc = { ...cocTemplate, shareId: 'K7M2QX9R4TBN' };
export const Shared: Story = {
  name: '共有中',
  args: {
    templates: templates.map((template) =>
      template.templateId === sharedCoc.templateId ? sharedCoc : template,
    ),
    selection: { status: 'saved', template: sharedCoc, sessionCount: 0 },
  },
};
export const SharedMobile: Story = {
  ...Shared,
  name: '共有中（スマホ）',
  globals: mobile,
};

export const OpenedShareLink: Story = {
  name: '共有リンクを開いた',
  args: { selection: { status: 'none' }, shareLink: openedShareLink },
};
export const OpenedShareLinkMobile: Story = {
  ...OpenedShareLink,
  name: '共有リンクを開いた（スマホ）',
  globals: mobile,
};

export const NotSelected: Story = {
  name: '選ぶ前',
  args: { selection: { status: 'none' } },
};
export const NotSelectedMobile: Story = {
  ...NotSelected,
  name: '選ぶ前（スマホ）',
  globals: mobile,
};

export const Empty: Story = {
  name: '自分のテンプレートなし',
  args: { templates: [], selection: { status: 'none' } },
};
export const EmptyMobile: Story = {
  ...Empty,
  name: '自分のテンプレートなし（スマホ）',
  globals: mobile,
};

export const NewTemplate: Story = {
  name: '新しく作る',
  args: {
    selection: {
      status: 'new',
      source: 'blank',
      draft: {
        name: '',
        channels: [
          {
            name: '一般',
            kind: 'text',
            isPerPlayer: false,
            playerAccess: 'write',
            spectatorAccess: 'hidden',
            target: 'all',
            slots: [],
          },
        ],
      },
    },
  },
};
export const NewTemplateMobile: Story = {
  ...NewTemplate,
  name: '新しく作る（スマホ）',
  globals: mobile,
};

export const LimitReached: Story = {
  name: '上限に達した',
  args: {
    templates: fullTemplates,
    selection: { status: 'none' },
  },
};
export const LimitReachedMobile: Story = {
  ...LimitReached,
  name: '上限に達した（スマホ）',
  globals: mobile,
};

export const NotFound: Story = {
  name: '見つからない',
  args: { selection: { status: 'not-found' } },
};
export const NotFoundMobile: Story = {
  ...NotFound,
  name: '見つからない（スマホ）',
  globals: mobile,
};

export const Guest: Story = {
  name: '未ログイン',
  render: () => (
    <LoginRequired
      title="チャンネル構成"
      message="チャンネル構成を編集するにはログインが必要です"
    />
  ),
};

/** 変更を残したままの移動の確認と、削除のあとの移動先を確かめる。 */
export const Moving: Story = {
  name: '画面を移る',
  decorators: [
    (Story) => (
      <MoveTracker>
        <Story />
      </MoveTracker>
    ),
  ],
};

/** 保存すると、別の画面で先に変えられていたと分かる。 */
export const Conflict: Story = {
  name: '別の画面で変更された',
  beforeEach: () => {
    mocked(saveChannelTemplateAction).mockResolvedValue(
      err({
        message: TEMPLATE_CONFLICT_MESSAGE,
        latest: {
          ...cocTemplate,
          name: '別の画面で直した卓',
          updatedAt: '2026-12-28T03:00:00+00:00',
        },
      }),
    );
  },
};
