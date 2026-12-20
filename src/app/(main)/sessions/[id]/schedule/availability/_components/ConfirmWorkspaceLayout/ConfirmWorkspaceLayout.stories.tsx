import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';

import { ConfirmWorkspaceLayout } from './ConfirmWorkspaceLayout';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Button } from '@/components/elements/button/button';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/日程の確定/Components/ConfirmWorkspaceLayout',
  component: ConfirmWorkspaceLayout,
  args: {
    calendarSection: (
      <BrowsePanel>
        <BrowsePanelHeader title="日程確定カレンダー" />
      </BrowsePanel>
    ),
    selectedTimeBlocksSection: (
      <>
        <BrowsePanel>
          <BrowsePanelHeader title="12月12日（土）の参加できる時間" />
        </BrowsePanel>
        <BrowsePanel>
          <BrowsePanelHeader title="日程を追加" />
        </BrowsePanel>
      </>
    ),
    sidebarSection: (
      <>
        <BrowsePanel>
          <BrowsePanelHeader title="おすすめ候補" />
        </BrowsePanel>
        <BrowsePanel>
          <BrowsePanelHeader title="選択中の日程" />
        </BrowsePanel>
      </>
    ),
    stickyBar: null,
    mobileSidebarOpen: false,
    onMobileSidebarOpenChange: fn(),
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();
    const { mobileSidebarOpen } = args;
    const setOpen = (open: boolean) => {
      args.onMobileSidebarOpenChange(open);
      updateArgs({ mobileSidebarOpen: open });
    };

    return (
      <ConfirmWorkspaceLayout
        {...args}
        mobileSidebarOpen={mobileSidebarOpen}
        onMobileSidebarOpenChange={setOpen}
        stickyBar={
          <Button
            onClick={() => setOpen(true)}
            aria-expanded={mobileSidebarOpen}
          >
            おすすめ
          </Button>
        }
      />
    );
  },
} satisfies Meta<typeof ConfirmWorkspaceLayout>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const MobileDrawer: Story = {
  name: 'ドロワー（スマホ）',
  args: { mobileSidebarOpen: true },
  globals: { viewport: { value: 'smartphone390' } },
};
