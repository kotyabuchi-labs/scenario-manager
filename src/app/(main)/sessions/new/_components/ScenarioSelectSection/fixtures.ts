import type { ScenarioSummary } from '../../interface';

export const scenarioFixture = {
  scenarioId: '01HY5K3XABCDEFGHIJKLMNOPQR',
  name: '深海より還る声',
  author: '潮見ルカ',
  systemName: 'クトゥルフ神話TRPG',
  systemColor: 'oklch(0.674 0.103 245)',
  minPlayer: 2,
  maxPlayer: 3,
  minPlaytime: 240,
  maxPlaytime: 300,
  handoutType: 'SECRET',
  scenarioImageUrl: '/storybook/scenario-umibe.jpg',
} satisfies ScenarioSummary;

/** 検索結果の一覧で使うシナリオ。画像の有無と配布の形がそろわないようにする */
export const scenarioFixtures = [
  scenarioFixture,
  {
    scenarioId: '01HY5K3XABCDEFGHIJKLMNOPQS',
    name: '雨音の館',
    author: '霧島ユウ',
    systemName: 'クトゥルフ神話TRPG',
    systemColor: 'oklch(0.674 0.103 245)',
    minPlayer: 1,
    maxPlayer: 2,
    minPlaytime: 120,
    maxPlaytime: 180,
    handoutType: 'NONE',
    scenarioImageUrl: null,
  },
  {
    scenarioId: '01HY5K3XABCDEFGHIJKLMNOPQT',
    name: '剣と灯火の街道',
    author: '灯野まひる',
    systemName: 'ソード・ワールド2.5',
    systemColor: 'oklch(0.674 0.103 30)',
    minPlayer: 3,
    maxPlayer: 5,
    minPlaytime: 300,
    maxPlaytime: 420,
    handoutType: 'PUBLIC',
    scenarioImageUrl: null,
  },
] satisfies ScenarioSummary[];
