import { fn } from 'storybook/test';

import { editorNote } from '../ConfirmAvailabilityWorkspace/styles';
import { AvailabilityTimeBlockEditor } from './AvailabilityTimeBlockEditor';

import { BrowsePanelHeader } from '@/components/blocks/BrowsePanel';

import type { Meta, StoryObj } from '@storybook/react';

const headingId = 'editor-heading';

const meta = {
  title: 'Pages/Sessions/共通/Components/AvailabilityTimeBlockEditor',
  component: AvailabilityTimeBlockEditor,
  args: {
    selectedDate: new Date('2026-12-13T19:00+09:00'),
    onAddTimeBlock: fn(() => ({ ok: true as const })),
    header: (
      <BrowsePanelHeader
        id={headingId}
        title="12月13日（日）に追加"
        description="30分単位 / 日跨ぎ可"
      />
    ),
    labelledBy: headingId,
    actionLabel: 'スケジュールを追加',
    actionPlacement: 'below',
    showTimeControls: true,
  },
} satisfies Meta<typeof AvailabilityTimeBlockEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const WithTimeControls: Story = { name: '時間調整付き' };

export const InlineAction: Story = {
  name: '入力欄の横に追加ボタン',
  args: {
    header: (
      <BrowsePanelHeader
        id={headingId}
        title="日程を追加"
        titleAddon={<p className={editorNote}>30分単位 / 日跨ぎ可</p>}
      />
    ),
    actionPlacement: 'inline',
    actionLabel: '追加',
    showTimeControls: false,
  },
};

export const Pending: Story = { name: '保存中', args: { isPending: true } };
