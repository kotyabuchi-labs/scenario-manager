import type {
  RegistrableSession,
  ReviewPage,
  ReviewWithUser,
  ScenarioDetail,
  SessionWithKeeper,
  VideoLinkWithSession,
} from '../../interface';

/** Storybookとテストで使う、DB由来の必須フィールドを満たした詳細データ。 */
export const scenarioFixture: ScenarioDetail = {
  scenarioId: '01K0000000000000000000SCN1',
  scenarioSystemId: 'sys_01',
  name: '海辺の町の怪奇譚',
  author: '名無しのGM',
  description: '閉ざされた港町で起きる連続失踪事件を追うシナリオ。',
  scenarioImageUrl: '/storybook/scenario-umibe.jpg',
  distributeUrl: 'https://example.com/scenarios/umibe',
  createdById: null,
  createdAt: '2026-06-01T10:00:00Z',
  updatedAt: '2026-06-01T10:00:00Z',
  sourceType: 'manual',
  sourceUrl: null,
  sourceFetchedAt: null,
  sortPlaytimeAsc: 240,
  sortPlaytimeDesc: 360,
  minPlayer: 3,
  maxPlayer: 4,
  minPlaytime: 240,
  maxPlaytime: 360,
  handoutType: 'SECRET',
  system: {
    systemId: 'sys_01',
    name: 'クトゥルフ神話TRPG',
    color: 'oklch(0.674 0.103 245)',
    createdAt: '2026-06-01T10:00:00Z',
    updatedAt: '2026-06-01T10:00:00Z',
  },
  tags: [
    {
      tagId: 't1',
      name: 'クローズド',
      color: 'oklch(0.65 0.15 25)',
      createdAt: '2026-06-01T10:00:00Z',
      updatedAt: '2026-06-01T10:00:00Z',
    },
  ],
  avgRating: 4.3,
  reviewCount: 12,
};

export const reviewFixture = {
  userReviewId: '01K0000000000000000000REV1',
  scenarioId: '01K0000000000000000000SCN1',
  sessionId: null,
  role: null,
  userId: 'u1',
  rating: 5,
  openComment: '探索と会話を楽しめました。',
  spoilerComment: '失踪事件の真相に驚きました。',
  createdAt: '2026-06-02T12:00:00Z',
  updatedAt: '2026-06-02T12:00:00Z',
  user: { userId: 'u1', nickname: 'はるか', userName: 'haruka', image: null },
} satisfies ReviewWithUser;

export const reviewFixtures = [
  {
    userReviewId: '01K0000000000000000000REV1',
    userId: 'u3',
    scenarioId: '01K0000000000000000000SCN1',
    sessionId: 'gs_02',
    role: 'PL',
    rating: 5,
    openComment: 'とても素敵なシナリオでした…！この余韻がたまりません。',
    spoilerComment: null,
    createdAt: '2026-06-02T12:00:00Z',
    updatedAt: '2026-06-02T12:00:00Z',
    user: {
      userId: 'u3',
      nickname: 'レン',
      userName: 'ren',
      image: '/storybook/avatar-ren.jpg',
    },
  },
  {
    userReviewId: '01K0000000000000000000REV2',
    userId: 'u2',
    scenarioId: '01K0000000000000000000SCN1',
    sessionId: 'gs_02',
    role: 'GM',
    rating: 4,
    openComment:
      'HOごとの導線が丁寧に作られていて、初心者GMでも回しやすかったです！',
    spoilerComment: '終盤の選択肢の分岐が特に好みでした。',
    createdAt: '2026-05-28T12:00:00Z',
    updatedAt: '2026-05-28T12:00:00Z',
    user: {
      userId: 'u2',
      nickname: 'もふもふ',
      userName: 'mofumofu',
      image: '/storybook/avatar-mofumofu.jpg',
    },
  },
] satisfies ReviewWithUser[];

/** 渡したレビューだけで、続きの無い1ページ目。 */
export const reviewPageOf = (
  reviews: ReviewWithUser[],
  page: Partial<ReviewPage> = {},
): ReviewPage => ({
  reviews,
  totalCount: reviews.length,
  hasMore: false,
  ...page,
});

export const sessionFixtures: SessionWithKeeper[] = [
  {
    gameSessionId: 'gs_01',
    sessionName: '海辺で過ごす、ゆるやかな時間',
    sessionPhase: 'RECRUITING',
    keeper: {
      userId: 'u1',
      nickname: 'はるか',
      image: '/storybook/avatar-haruka.jpg',
    },
    participantCount: 2,
    maxParticipantCount: 5,
    schedule: {
      date: '2027-06-15',
      startTime: '20:00',
      endTime: null,
      endDate: null,
    },
  },
  {
    gameSessionId: 'gs_03',
    sessionName: '日程調整中の卓',
    sessionPhase: 'PREPARATION',
    keeper: null,
    participantCount: 2,
    maxParticipantCount: null,
    schedule: null,
  },
  {
    gameSessionId: 'gs_02',
    sessionName: '週末しっとり卓',
    sessionPhase: 'COMPLETED',
    keeper: {
      userId: 'u2',
      nickname: 'もふもふ',
      image: '/storybook/avatar-mofumofu.jpg',
    },
    participantCount: 4,
    maxParticipantCount: 4,
    schedule: {
      date: '2026-05-19',
      startTime: '06:00',
      endTime: null,
      endDate: null,
    },
  },
];

export const registrableSessionFixtures: RegistrableSession[] = [
  {
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FB2',
    sessionName: '深海卓 第2回',
    schedule: {
      date: '2026-11-16',
      startTime: '21:00',
      endTime: null,
      endDate: null,
    },
  },
  {
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FB1',
    sessionName: '深海卓 第1回',
    schedule: null,
  },
];

export const videoFixture: VideoLinkWithSession = {
  videoLinkId: '01K00000000000000000000VD1',
  scenarioId: '01K0000000000000000000SCN1',
  sessionId: 'gs_01',
  createdById: 'u1',
  createdAt: '2026-06-02T12:00:00Z',
  updatedAt: '2026-06-02T12:00:00Z',
  videoUrl: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
  title: '【CoC】深海より還る声 前編',
  spoiler: true,
  session: { gameSessionId: 'gs_01' },
  user: { userId: 'u1', userName: 'haruka', nickname: 'はるか' },
};
