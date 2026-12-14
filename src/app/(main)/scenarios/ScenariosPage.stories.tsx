import { PageStoryFrame } from '../../../../.storybook/components/PageStoryFrame';
import { ScenarioListPanel } from './_components/ScenarioListPanel';
import {
  scenarios,
  systems,
  tags,
} from './_components/ScenarioListPanel/fixtures';
import { useScenarioListFixture } from './_components/ScenarioListPanel/useScenarioListFixture';
import { ScenarioShell } from './_components/ScenarioShell';

import type { Meta, StoryObj } from '@storybook/react';
import type { ScenarioListItem } from './interface';

const ScenariosPagePreview = ({
  items = scenarios,
  isLoading = false,
}: {
  items?: ScenarioListItem[];
  isLoading?: boolean;
}) => {
  // 実際の画面は20件ずつ読み込むので、続きがある状態（「もっと見る」あり）で見せる
  const listProps = useScenarioListFixture(items, true);
  return (
    <ScenarioShell
      list={
        <ScenarioListPanel
          systems={systems}
          tags={tags}
          {...listProps}
          isLoading={isLoading}
        />
      }
    />
  );
};

const meta = {
  title: 'Pages/Scenarios/一覧',
  component: ScenariosPagePreview,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/scenarios' } },
  },
  decorators: [
    (Story, { parameters }) => (
      <PageStoryFrame searchParams={parameters.searchParams ?? ''}>
        <Story />
      </PageStoryFrame>
    ),
  ],
  // PC の広い幅では左に常設の絞り込みパネル、狭い幅では「絞り込み」ボタン（シート）になる
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof ScenariosPagePreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '既定' };
/** 条件を指定済み（チェック・スライダーの復元と「フィルターをクリア」） */
export const WithActiveFilters: Story = {
  name: '条件あり',
  parameters: {
    searchParams: '?systems=coc7,coc6&minPlayer=2&maxPlayer=4',
  },
};
export const Empty: Story = { name: '空', args: { items: [] } };
export const Loading: Story = { name: '読み込み中', args: { isLoading: true } };
/** スマホ幅: 絞り込みは見出し行の「絞り込み」ボタンからシートで開く */
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
