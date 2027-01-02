import { pageStoryUser } from '../../../../../.storybook/components/PageStoryFrame';
import { SCENARIO_LIST_PATH } from '../routePaths';
import { ScenarioList } from './ScenarioList';

import { AuthProvider } from '@/context';

import type { Meta, StoryObj } from '@storybook/react';
import type { ScenarioListItem } from '../interface';

const tag = (id: string, name: string, hue: number) => ({
  tagId: id,
  name,
  color: `oklch(0.674 0.103 ${hue})`,
});

const mk = (
  over: Partial<{
    scenarioId: string;
    isFavorite: ScenarioListItem['isFavorite'];
    name: string;
    system: { systemId: string; name: string };
    tags: { tagId: string; name: string; color: string | null }[];
    minPlayer: number;
    maxPlayer: number;
    minPlaytime: number;
    maxPlaytime: number;
  }>,
): ScenarioListItem =>
  ({
    scenarioId: '01K0000000000000000000SCNS',
    isFavorite: false,
    name: 'シナリオ',
    description: '夏の海辺の町を舞台にした、探索とRPを中心としたシナリオです。',
    minPlayer: 3,
    maxPlayer: 4,
    minPlaytime: 180,
    maxPlaytime: 300,
    scenarioImageUrl: null,
    system: { systemId: 'coc6', name: 'CoC 6版' },
    tags: [],
    ...over,
  }) as unknown as ScenarioListItem;

const scenarios: ScenarioListItem[] = [
  mk({
    scenarioId: '01K0000000000000000000SCN1',
    name: '海辺のあいまいな約束',
    tags: [
      tag('a', 'クローズド', 20),
      tag('b', '現代日本', 245),
      tag('c', '青春', 312),
    ],
  }),
  mk({
    scenarioId: '01K0000000000000000000SCN2',
    isFavorite: true,
    name: '黄昏の街で、きみに問う',
    system: { systemId: 'coc7', name: 'クトゥルフ神話TRPG' },
    tags: [tag('d', 'クローズド', 20), tag('e', '探索', 90)],
    minPlayer: 2,
    maxPlayer: 3,
  }),
  mk({
    scenarioId: '01K0000000000000000000SCN3',
    name: '夢のつづきは、花のあとで',
    system: { systemId: 'emo', name: 'エモクロアTRPG' },
    tags: [tag('f', '和風', 140), tag('g', '感情RP', 312)],
  }),
  mk({
    scenarioId: '01K0000000000000000000SCN4',
    name: '雨上がりに君と',
    system: { systemId: 'coc7', name: 'CoC 7版' },
    tags: [],
  }),
  mk({
    scenarioId: '01K0000000000000000000SCN5',
    name: '箱庭の観測者',
    system: { systemId: 'ins', name: 'インセイン' },
    tags: [tag('h', 'シリアス', 282), tag('i', '考察', 255)],
  }),
  mk({
    scenarioId: '01K0000000000000000000SCN6',
    name: '終末にさよなら',
    system: { systemId: 'dx', name: 'ダブルクロス The 3rd' },
    tags: [tag('j', '戦闘', 20)],
  }),
];

const meta = {
  title: 'Pages/Scenarios/一覧/Components/ScenarioList',
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true },
  },
  decorators: [
    (Story) => (
      // ScenarioDetailPanel のストーリー背景に合わせる
      // （モック画像の背景実測値。現行 canvas トークンより緑みが強い）
      <div style={{ background: '#f5f9f1', padding: 24 }}>
        <AuthProvider initialUser={pageStoryUser}>
          <Story />
        </AuthProvider>
      </div>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * カードの一覧
 */
export const Current: Story = {
  name: '既定',
  render: () => (
    <ScenarioList scenarios={scenarios} listHref={SCENARIO_LIST_PATH} />
  ),
};
