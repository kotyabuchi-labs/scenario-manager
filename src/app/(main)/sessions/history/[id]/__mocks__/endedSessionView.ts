import { isNil, uniqBy } from 'ramda';

import { createMySession } from '../../../__mocks__/sessionMocks';
import { buildHistoryOverviewUrl } from '../../../listQueries';

import type {
  HistoryOverview,
  HistorySession,
  SearchResult,
  UpcomingSessionPage,
} from '../../../interface';
import type { EndedSessionView, OwnScenarioReview } from '../interface';
import type { SessionRecapValues } from '../schema';

export const endedSessionViewerId = 'akane';

export const playedScenario = {
  scenarioId: '01ARZ3NDEKTSV4RRFFQ69G5FBA',
  name: '廃線ラストトレイン',
  scenarioImageUrl: '/storybook/scenario-umibe.jpg',
  minPlaytime: 240,
  maxPlaytime: 300,
  system: { name: 'クトゥルフ神話TRPG', color: 'oklch(0.674 0.103 245)' },
  reviewCount: 12,
  avgRating: 4.4,
} satisfies NonNullable<EndedSessionView['scenario']>;

const emokloreSystem = {
  name: 'エモクロアTRPG',
  color: 'oklch(0.674 0.103 148)',
};

const gm = {
  userId: 'shiori',
  userName: 'shiori_gm',
  displayName: 'しおり',
  image: '/storybook/avatar-haruka.jpg',
};

const keeper = {
  userId: gm.userId,
  nickname: gm.displayName,
  image: gm.image,
  participantType: 'KEEPER',
} satisfies EndedSessionView['participants'][number];

const player = {
  userId: endedSessionViewerId,
  nickname: 'あかね',
  image: null,
  participantType: 'PLAYER',
} satisfies EndedSessionView['participants'][number];

const minato = {
  userId: 'minato',
  nickname: 'みなと',
  image: '/storybook/avatar-ren.jpg',
  participantType: 'PLAYER',
} satisfies EndedSessionView['participants'][number];

export const ownReviewFixture = {
  userReviewId: '01ARZ3NDEKTSV4RRFFQ69G5FC0',
  scenarioId: playedScenario.scenarioId,
  sessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  userId: endedSessionViewerId,
  rating: 4,
  openComment:
    '列車の中だけで進むのに、最後まで飽きませんでした。推理が好きな人におすすめです。',
  spoilerComment: '車掌の正体に気づいた瞬間が、いちばん盛り上がりました。',
  createdAt: '2026-11-23T03:00:00Z',
  updatedAt: '2026-11-23T03:00:00Z',
} satisfies OwnScenarioReview['review'];

export const recapFixture = {
  result: '全員生還',
  body: '遊んでくださってありがとうございました！終点の駅での判断がとても良くて、全員生還ルートに入れました。車掌さんとのロールプレイが特に印象に残っています。\n\n次回の続編を遊ぶ場合は、今回の探索者をそのまま使えます。SAN値の回復は終了時の値から1d10でどうぞ。',
} satisfies SessionRecapValues;

const completedSessionId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

const completed = {
  gameSessionId: completedSessionId,
  sessionName: '廃線ラストトレイン卓',
  sessionPhase: 'COMPLETED',
  completedAt: '2026-11-22T09:10:00Z',
  schedule: { date: '2026-11-22', durationMinutes: 310 },
  scenario: playedScenario,
  gm,
  participants: [
    keeper,
    player,
    minato,
    {
      userId: 'yuzuki',
      nickname: 'ゆずき',
      image: '/storybook/avatar-mofumofu.jpg',
      participantType: 'PLAYER',
    },
  ],
  viewerRole: 'PLAYER',
  currentUserId: endedSessionViewerId,
  recap: { ...recapFixture, canEdit: false },
  ownReview: { review: null, isPlayed: true, sessionId: completedSessionId },
} satisfies EndedSessionView;

export const endedSessionViews = {
  completed,
  reviewed: {
    ...completed,
    ownReview: { ...completed.ownReview, review: ownReviewFixture },
  },
  reviewUnavailable: { ...completed, ownReview: 'unavailable' },
  host: {
    ...completed,
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
    sessionName: 'ひだまりの喫茶店',
    completedAt: '2026-11-15T10:00:00Z',
    schedule: { date: '2026-11-15', durationMinutes: 180 },
    scenario: {
      ...playedScenario,
      scenarioId: '01ARZ3NDEKTSV4RRFFQ69G5FBB',
      name: 'ひだまりの喫茶店',
      scenarioImageUrl: null,
      minPlaytime: 180,
      maxPlaytime: 180,
      system: emokloreSystem,
      reviewCount: 0,
      avgRating: null,
    },
    participants: [keeper, minato],
    viewerRole: 'host',
    recap: { result: '', body: '', canEdit: true },
    ownReview: { ...completed.ownReview, sessionId: undefined },
  },
  cancelled: {
    ...completed,
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
    sessionName: '雨音の図書館',
    sessionPhase: 'CANCELLED',
    completedAt: null,
    schedule: { date: '2026-11-08', durationMinutes: null },
    scenario: {
      ...playedScenario,
      scenarioId: '01ARZ3NDEKTSV4RRFFQ69G5FBC',
      name: '雨音の図書館',
      scenarioImageUrl: null,
      minPlaytime: 180,
      maxPlaytime: 240,
      system: emokloreSystem,
    },
    participants: [keeper, player],
    recap: null,
    ownReview: null,
  },
  spectator: {
    ...completed,
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAY',
    sessionName: '月蝕の灯台守',
    completedAt: '2026-10-25T12:00:00Z',
    schedule: { date: '2026-10-25', durationMinutes: 240 },
    scenario: {
      ...playedScenario,
      scenarioId: '01ARZ3NDEKTSV4RRFFQ69G5FBD',
      name: '月蝕の灯台守',
    },
    participants: [keeper, minato, { ...player, participantType: 'SPECTATOR' }],
    viewerRole: 'SPECTATOR',
    ownReview: { ...completed.ownReview, sessionId: undefined },
  },
  noScenario: {
    ...completed,
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
    sessionName: '探索者たちの後日談',
    completedAt: '2026-10-11T11:00:00Z',
    schedule: { date: '2026-10-11', durationMinutes: 120 },
    scenario: null,
    participants: [keeper, player],
    ownReview: null,
  },
  noSchedule: {
    ...completed,
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FB0',
    sessionName: '廃線ラストトレイン 初回卓',
    completedAt: '2026-10-03T11:00:00Z',
    schedule: null,
    participants: [keeper, player, minato],
    recap: null,
  },
} satisfies Record<string, EndedSessionView>;

// 同じセッションをレビューの状態だけ変えたものは、一覧では1件にする。
const historySessions = uniqBy(
  ({ gameSessionId }) => gameSessionId,
  Object.values<EndedSessionView>(endedSessionViews),
).map((view) => {
  const isOrganizer = view.viewerRole === 'host';

  return createMySession({
    gameSessionId: view.gameSessionId,
    sessionName: view.sessionName,
    sessionPhase: view.sessionPhase,
    schedulePhase: isNil(view.schedule) ? 'ADJUSTING' : 'CONFIRMED',
    scheduleDate: view.schedule?.date ?? null,
    durationMinutes: view.schedule?.durationMinutes ?? null,
    scenarioId: view.scenario?.scenarioId ?? null,
    scenario: view.scenario,
    participants: view.participants,
    confirmedCount: view.participants.length,
    myRole: view.viewerRole === 'host' ? null : view.viewerRole,
    isOrganizer,
    myParticipantStatus: isOrganizer ? null : 'CONFIRMED',
  });
});

const overview = {
  year: 2026,
  summary: {
    sessionCount: 5,
    keeperCount: 0,
    playMinutes: 850,
    companionCount: 3,
  },
  facets: {
    roles: { keeper: 0, player: 4, spectator: 1 },
    statuses: { completed: 5, cancelled: 1 },
    systems: [
      {
        systemId: 'coc',
        name: playedScenario.system.name,
        count: 3,
      },
      { systemId: 'emoklore', name: emokloreSystem.name, count: 2 },
    ],
  },
} satisfies HistoryOverview;

export const fetchEndedSessionHistory: typeof fetch = async (input) => {
  const { pathname, searchParams } = new URL(
    String(input),
    'http://storybook.local',
  );

  if (pathname === '/api/sessions/upcoming') {
    return Response.json({
      sessions: [],
      totalCount: 0,
      recruitingCount: 0,
    } satisfies UpcomingSessionPage);
  }
  if (pathname === buildHistoryOverviewUrl()) {
    return Response.json(overview);
  }
  if (pathname !== '/api/sessions/history') {
    return new Response(null, { status: 404 });
  }

  const roles = searchParams.get('roles')?.split(',') ?? [];
  const statuses = searchParams.get('statuses')?.split(',') ?? [];
  const systemIds = searchParams.get('systems')?.split(',') ?? [];
  const systemNames = overview.facets.systems
    .filter(({ systemId }) => systemIds.includes(systemId))
    .map(({ name }) => name);
  const sessions = historySessions.filter(
    ({ myRole, sessionPhase, scenario }) =>
      (roles.length === 0 || roles.includes(myRole?.toLowerCase() ?? '')) &&
      (statuses.length === 0 ||
        statuses.includes(sessionPhase.toLowerCase())) &&
      (systemIds.length === 0 ||
        systemNames.includes(scenario?.system?.name ?? '')),
  );
  if (searchParams.get('sort') === 'date_asc') sessions.reverse();

  return Response.json({
    sessions,
    totalCount: sessions.length,
  } satisfies SearchResult<HistorySession>);
};
