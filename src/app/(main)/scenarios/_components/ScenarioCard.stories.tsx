import { pageStoryUser } from '../../../../../.storybook/components/PageStoryFrame';
import { ScenarioCard } from './ScenarioCard';
import { ScenarioCardSkeleton } from './ScenarioCardSkeleton';

import { AuthProvider } from '@/context';

import type { Meta, StoryObj } from '@storybook/react';
import type { ScenarioCardData } from '../interface';

const baseScenario: ScenarioCardData = {
  scenarioId: '01K0000000000000000000SCN1',
  isFavorite: false,
  name: '海辺のあいまいな約束',
  description:
    '夏の海辺の町を舞台にした、探索とRPを中心としたシナリオです。とある約束にまつわる、些細で大切な物語。',
  minPlayer: 3,
  maxPlayer: 4,
  minPlaytime: 180,
  maxPlaytime: 300,
  scenarioImageUrl: null,
  system: { name: 'CoC 6版', color: '' },
  tags: [
    { tagId: 't1', name: 'クローズド', color: 'oklch(0.674 0.103 20)' },
    { tagId: 't2', name: '現代日本', color: 'oklch(0.674 0.103 245)' },
    { tagId: 't3', name: '青春', color: 'oklch(0.674 0.103 312)' },
  ],
};
const { scenarioId: _scenarioId, ...previewScenario } = baseScenario;

const meta = {
  title: 'Pages/Scenarios/一覧/Components/ScenarioCard',
  component: ScenarioCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    nextjs: { appDirectory: true },
  },
  decorators: [
    (Story) => (
      // カード面とパネルの明るさの差を確認できるよう、ページ背景の上に置く
      <div
        style={{
          width: 300,
          padding: 24,
          background: 'var(--colors-bg-page)',
        }}
      >
        <AuthProvider initialUser={pageStoryUser}>
          <Story />
        </AuthProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof ScenarioCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * デフォルト（画像なし＝プレースホルダー、カラータグ）
 */
export const Default: Story = {
  name: '既定',
  args: { scenario: baseScenario },
};

export const Favorited: Story = {
  name: 'お気に入り済み',
  args: { scenario: { ...baseScenario, isFavorite: true } },
};

/** お気に入りの状態を確認できなかったとき（未登録に見せないよう、ハートを出さない） */
export const FavoriteUnknown: Story = {
  name: 'お気に入りを確認できない',
  args: { scenario: { ...baseScenario, isFavorite: null } },
};
export const Preview: Story = {
  name: 'プレビュー',
  args: { scenario: previewScenario, titleLevel: 'h3' },
};

export const Loading: Story = {
  name: '読み込み中',
  args: { scenario: baseScenario },
  render: () => <ScenarioCardSkeleton />,
};

/**
 * 色未設定タグ（グレーにフォールバック）
 */
export const TagsWithoutColor: Story = {
  name: '色なしのタグ',
  args: {
    scenario: {
      ...baseScenario,
      tags: [
        { tagId: 't1', name: 'クローズド', color: null },
        { tagId: 't2', name: '未分類', color: null },
      ],
    },
  },
};

/**
 * 長いタイトル＋多数タグ（3件で打ち切り）
 */
export const LongTitleManyTags: Story = {
  name: '長いタイトルと多いタグ',
  args: {
    scenario: {
      ...baseScenario,
      name: '終わらない夏のループの果てに、きみと交わした約束のかけら',
      tags: [
        { tagId: 't1', name: 'クローズド', color: 'oklch(0.674 0.103 20)' },
        { tagId: 't2', name: '現代日本', color: 'oklch(0.674 0.103 245)' },
        { tagId: 't3', name: '青春', color: 'oklch(0.674 0.103 312)' },
        { tagId: 't4', name: '感動', color: 'oklch(0.674 0.103 90)' },
        { tagId: 't5', name: '切ない', color: 'oklch(0.674 0.103 282)' },
      ],
    },
  },
};

/**
 * 概要なし・タグなし（最小）
 */
export const Minimal: Story = {
  name: '最小限',
  args: {
    scenario: {
      ...baseScenario,
      description: null,
      tags: [],
    },
  },
};

/**
 * ホバー状態（面が白に寄り、境界線が一段濃くなり、タイトルに下線が出る。要素は動かない）
 * PandaCSS の _hover / _groupHover は [data-hover] でも有効になるため、それで再現する。
 */
export const Hover: Story = {
  name: 'ホバー',
  args: { scenario: baseScenario },
  play: ({ canvasElement }) => {
    canvasElement.querySelector('article')?.setAttribute('data-hover', '');
  },
};

/**
 * キーボードフォーカス状態（2px のフォーカスリング＋境界線を primary に）
 */
export const FocusVisible: Story = {
  name: 'キーボードでのフォーカス',
  args: { scenario: baseScenario },
  play: ({ canvasElement }) => {
    canvasElement.querySelector('a')?.focus();
  },
};
