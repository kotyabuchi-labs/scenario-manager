import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';

import { SubmitWorkspaceLayout } from './SubmitWorkspaceLayout';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Button } from '@/components/elements/button/button';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/スケジュールの提出/Components/SubmitWorkspaceLayout',
  component: SubmitWorkspaceLayout,
  args: {
    calendarSection: (
      <BrowsePanel>
        <BrowsePanelHeader title="スケジュールカレンダー" />
      </BrowsePanel>
    ),
    selectedTimeBlocksSection: (
      <>
        <BrowsePanel>
          <BrowsePanelHeader title="12月12日（土）に追加" />
        </BrowsePanel>
        <BrowsePanel>
          <BrowsePanelHeader title="あなたのスケジュール 0件" />
        </BrowsePanel>
      </>
    ),
    sidebarSection: (
      <BrowsePanel>
        <BrowsePanelHeader title="他の人のスケジュール" />
      </BrowsePanel>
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
      <SubmitWorkspaceLayout
        {...args}
        mobileSidebarOpen={mobileSidebarOpen}
        onMobileSidebarOpenChange={setOpen}
        stickyBar={
          <Button
            onClick={() => setOpen(true)}
            aria-expanded={mobileSidebarOpen}
          >
            他の人のスケジュール
          </Button>
        }
      />
    );
  },
} satisfies Meta<typeof SubmitWorkspaceLayout>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const MobileDrawer: Story = {
  name: 'ドロワー（スマホ）',
  args: { mobileSidebarOpen: true },
  globals: { viewport: { value: 'smartphone390' } },
};
