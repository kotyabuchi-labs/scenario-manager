import { INITIAL_VIEWPORTS } from 'storybook/viewport';

import { TwoPaneShell } from './TwoPaneShell';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';

import type { Meta, StoryObj } from '@storybook/react';

const LIST_PATH = '/entries';
const DETAIL_PATH = '/entries/example';

const meta = {
  title: 'Blocks/TwoPaneShell',
  component: TwoPaneShell,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: LIST_PATH } },
    viewport: {
      options: {
        ...INITIAL_VIEWPORTS,
        desktop: {
          name: 'Desktop',
          styles: { width: '1440px', height: '900px' },
          type: 'desktop',
        },
      },
    },
  },
  globals: {
    viewport: { value: 'desktop', isRotated: false },
  },
  args: {
    listLabel: '投稿一覧',
    detailLabel: '投稿詳細',
    isDetailRoute: false,
    listReturnPosition: {
      isDetailHref: (pathname) => pathname === DETAIL_PATH,
      getScroller: () => window,
    },
    list: (
      <BrowsePanel layout="list">
        <BrowsePanelHeader level="h1" layout="list" title="投稿一覧" />
        <p>カレンダーに祝日を表示してほしい</p>
        <p>検索結果を新しい順に並べたい</p>
      </BrowsePanel>
    ),
  },
} satisfies Meta<typeof TwoPaneShell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithDetail: Story = {
  name: '詳細つき',
  parameters: {
    nextjs: { appDirectory: true, navigation: { pathname: DETAIL_PATH } },
  },
  args: {
    isDetailRoute: true,
    list: (
      <BrowsePanel
        layout="compact"
        fixedHeader={<BrowsePanelHeader layout="compact" title="投稿一覧" />}
      >
        <p>カレンダーに祝日を表示してほしい</p>
        <p>検索結果を新しい順に並べたい</p>
      </BrowsePanel>
    ),
    children: (
      <BrowsePanel layout="detail">
        <BrowsePanelHeader
          level="h1"
          layout="detail"
          title="カレンダーに祝日を表示してほしい"
        />
        <p>日程を相談するときに、祝日もカレンダーで確認したいです。</p>
      </BrowsePanel>
    ),
  },
};

export const NarrowDetail: Story = {
  name: '狭い詳細',
  ...WithDetail,
  globals: {
    viewport: { value: 'mobile1', isRotated: false },
  },
};
