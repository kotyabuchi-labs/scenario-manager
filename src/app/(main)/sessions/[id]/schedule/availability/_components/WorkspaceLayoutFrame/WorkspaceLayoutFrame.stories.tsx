import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';

import { WorkspaceLayoutFrame } from './WorkspaceLayoutFrame';

import { resolveSessionDetailReturnTo } from '@/app/(main)/sessions/routeState';
import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Button } from '@/components/elements/button/button';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/共通/Components/WorkspaceLayoutFrame',
  component: WorkspaceLayoutFrame,
  args: {
    heading: {
      backHref: resolveSessionDetailReturnTo(
        undefined,
        '01ARZ3NDEKTSV4RRFFQ69G5FAV',
      ),
      title: '日程を確定する',
      sessionName: '深海卓 第2回',
      description: 'スケジュールの提出 4 / 5人（かいさんが未提出）',
    },
    main: (
      <BrowsePanel>
        <BrowsePanelHeader title="日程確定カレンダー" />
      </BrowsePanel>
    ),
    sidebar: (
      <BrowsePanel>
        <BrowsePanelHeader title="おすすめ候補" />
      </BrowsePanel>
    ),
    sidebarTitle: '候補と選択中の日程',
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
      <WorkspaceLayoutFrame
        {...args}
        mobileSidebarOpen={mobileSidebarOpen}
        onMobileSidebarOpenChange={setOpen}
        main={
          <>
            {args.main}
            <Button
              onClick={() => setOpen(true)}
              aria-expanded={mobileSidebarOpen}
              size="sm"
            >
              候補と選択中の日程
            </Button>
          </>
        }
      />
    );
  },
} satisfies Meta<typeof WorkspaceLayoutFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const MobileDrawer: Story = {
  name: 'ドロワー（スマホ）',
  args: { mobileSidebarOpen: true },
  globals: { viewport: { value: 'smartphone390' } },
};
