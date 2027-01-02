import { useState } from 'react';
import { isNil } from 'ramda';

import { tags } from '../../../_components/ScenarioListPanel/fixtures';
import { pickNextSession, sortRelatedSessions } from '../../relatedSessions';
import { getScenarioDetailSections } from '../../sections';
import {
  registrableSessionFixtures,
  reviewFixtures,
  reviewPageOf,
  scenarioFixture,
  sessionFixtures,
  videoFixture,
} from './fixtures';
import {
  ScenarioDetailPanel,
  type ScenarioDetailPanelProps,
} from './ScenarioDetailPanel';

import { useAuth } from '@/context';
import { parseTimestamp } from '@/lib/dateTime';
import { ok } from '@/types/result';

const now = '2026-12-01T00:00:00.000Z';
const storyDate = parseTimestamp(now);
const scenario = {
  ...scenarioFixture,
  scenarioId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  scenarioSystemId: 'coc7',
  system: { ...scenarioFixture.system, systemId: 'coc7' },
  tags: tags.slice(0, 2),
  description:
    '潮風が運ぶ不穏な噂。閉ざされた港町で起きる連続失踪事件を追う、現代日本クローズドシナリオ。',
  avgRating: 4.5,
  reviewCount: reviewFixtures.length,
};

export const detailStoryArgs = {
  scenario,
  sections: getScenarioDetailSections(scenario),
  sessions: sortRelatedSessions(sessionFixtures, storyDate),
  nextSession: pickNextSession(sessionFixtures, storyDate),
  reviewPage: reviewPageOf(
    reviewFixtures.map((review) => ({
      ...review,
      scenarioId: scenario.scenarioId,
    })),
  ),
  videos: [
    {
      ...videoFixture,
      scenarioId: scenario.scenarioId,
      videoUrl: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    },
    {
      ...videoFixture,
      videoLinkId: '01K00000000000000000000VD2',
      scenarioId: scenario.scenarioId,
      videoUrl: 'https://www.nicovideo.jp/watch/sm9',
      title: '【CoC】深海より還る声 後編',
      spoiler: false,
      user: { userId: 'u3', userName: 'ren', nickname: 'レン' },
    },
  ],
  playedCount: 32,
  now,
  isLoggedIn: true,
  canEdit: false,
  isFavorite: false,
  isPlayed: false,
  hasOwnReview: false,
  registrableSessions: registrableSessionFixtures,
  onSetFavorite: async (): ReturnType<
    ScenarioDetailPanelProps['onSetFavorite']
  > => ok(undefined),
  onSetPlayed: async (): ReturnType<ScenarioDetailPanelProps['onSetPlayed']> =>
    ok(undefined),
} satisfies ScenarioDetailPanelProps;

export const detailStoryVariants = {
  noImage: { scenario: { ...scenario, scenarioImageUrl: null } },
  noReviews: {
    scenario: { ...scenario, avgRating: null, reviewCount: 0 },
    reviewPage: reviewPageOf([]),
  },
  noSessions: { sessions: [], nextSession: null },
  longContent: {
    scenario: {
      ...scenario,
      name: '閉ざされた港町に残された約束と失踪事件の真相を探る長い物語',
      description:
        '潮風が運ぶ不穏な噂を頼りに、町の住人たちの記憶をたどります。\n'.repeat(
          20,
        ),
    },
  },
  loggedOut: { isLoggedIn: false, registrableSessions: [] },
  editable: { canEdit: true },
  /** シナリオのほかは、どれも読み込めなかった状態 */
  loadFailed: {
    reviewPage: null,
    sessions: null,
    nextSession: null,
    videos: null,
    playedCount: null,
    isFavorite: null,
    isPlayed: null,
    hasOwnReview: null,
  },
  played: { isPlayed: true, playedCount: detailStoryArgs.playedCount + 1 },
} satisfies Record<string, Partial<ScenarioDetailPanelProps>>;

/**
 * Server Action の再検証後に確定する表示を、ローカルで再現する。
 * Storybook 専用（詳細ページ・パネル・2ペインの Story で共有する）。アプリからは使わない。
 */
export const ScenarioDetailPanelPreview = (args: ScenarioDetailPanelProps) => {
  const { user } = useAuth();
  const [favoriteOverride, setFavoriteOverride] = useState<boolean>();
  const [playedOverride, setPlayedOverride] = useState<boolean>();
  const isFavorite = favoriteOverride ?? args.isFavorite;
  const isPlayed = playedOverride ?? args.isPlayed;
  const playedCount = isNil(args.playedCount)
    ? null
    : args.playedCount + Number(isPlayed) - Number(args.isPlayed);

  return (
    <ScenarioDetailPanel
      {...args}
      {...(isNil(user) ? {} : { currentUserId: user.userId })}
      sections={getScenarioDetailSections(args.scenario)}
      isFavorite={isFavorite}
      isPlayed={isPlayed}
      playedCount={playedCount}
      onSetFavorite={async (nextValue) => {
        const result = await args.onSetFavorite(nextValue);
        if (result.success) setFavoriteOverride(nextValue);
        return result;
      }}
      onSetPlayed={async (nextValue) => {
        // プレイ済みの失敗は ScenarioDetailActions の Story で見せるので、ここでは常に成功させる
        setPlayedOverride(nextValue);
        return ok(undefined);
      }}
    />
  );
};
