import { createPublicSession } from '../../../sessions/__mocks__/sessionMocks';
import { getPlayStats, groupPlayRecordsByMonth } from '../playStats';

import type { FollowPeople } from '../follow/adapter';
import type { PlayRecord, UserReview } from '../interface';
import type { UserViewModel } from '../viewModel';

const shiori = {
  userId: '01HKEEPER00000000000000001',
  userName: 'shiori_gm',
  nickname: 'しおり',
  bio: 'クトゥルフ神話TRPGのGMを中心に、月2〜3卓ほど回しています。初心者さん歓迎の卓が多めです。ゆったり進行・ロールプレイ重視。',
  image: null,
} satisfies UserViewModel['user'];

const cthulhu = 'クトゥルフ神話TRPG';
const emoklore = 'エモクロアTRPG';

const participants = ['あかね', 'みなと', 'ゆう', 'こはる', 'れい'].map(
  (nickname, index) => ({
    userId: `participant-${index + 1}`,
    nickname,
    image: null,
  }),
);

const createPlayRecord = (
  gameSessionId: string,
  sessionName: string,
  startsAt: string,
  systemName: string,
  role: PlayRecord['role'],
  durationMinutes: number | null,
  members: PlayRecord['participants'],
  sessionPhase: PlayRecord['sessionPhase'] = 'COMPLETED',
): PlayRecord => ({
  gameSessionId,
  sessionName,
  sessionPhase,
  scenario: {
    scenarioId: `scenario-${gameSessionId}`,
    name: sessionName,
    systemName,
  },
  startsAt,
  durationMinutes,
  role,
  participants: members,
});

export const completedPlayRecord = createPlayRecord(
  'train-session',
  '廃線ラストトレイン卓',
  '2026-11-22T04:00:00Z',
  cthulhu,
  'GM',
  300,
  participants.slice(0, 3),
);
export const cancelledPlayRecord = createPlayRecord(
  'library-session',
  '雨音の図書館',
  '2026-11-08T04:00:00Z',
  emoklore,
  'PL',
  null,
  participants.slice(3),
  'CANCELLED',
);

const playRecords = [
  completedPlayRecord,
  cancelledPlayRecord,
  createPlayRecord(
    'night-session',
    '夜鳴きの街 第3話',
    '2026-11-01T04:00:00Z',
    'ダブルクロス',
    'PL',
    240,
    participants.slice(1, 4),
  ),
  createPlayRecord(
    'lighthouse-session',
    '月蝕の灯台守',
    '2026-10-25T04:00:00Z',
    cthulhu,
    'GM',
    240,
    participants.slice(0, 4),
  ),
  createPlayRecord(
    'passengers-session',
    '最終列車の乗客名簿',
    '2026-10-11T04:00:00Z',
    'マーダーミステリー',
    'PL',
    240,
    participants,
  ),
  createPlayRecord(
    'deep-sea-session',
    '深海より還る声',
    '2026-09-27T04:00:00Z',
    cthulhu,
    'GM',
    240,
    participants.slice(2, 4),
  ),
];

const reviews = [
  {
    userReviewId: 'review-library',
    userId: shiori.userId,
    scenarioId: 'scenario-library',
    scenario: { scenarioId: 'scenario-library', name: '雨音の図書館' },
    sessionId: 'library-session',
    session: { keeperId: 'other-gm', startsAt: '2026-11-08T04:00:00Z' },
    role: 'PL',
    rating: 5,
    openComment:
      '静かな雰囲気の中で少しずつ真相に近づいていく感覚がとても良かったです。2人でじっくり話し合える構成で、初めての方とも遊びやすいと思います。',
    spoilerComment: null,
    createdAt: '2026-11-09T12:00:00Z',
    updatedAt: '2026-11-09T12:00:00Z',
  },
  {
    userReviewId: 'review-deep-sea',
    userId: shiori.userId,
    scenarioId: 'scenario-deep-sea',
    scenario: { scenarioId: 'scenario-deep-sea', name: '深海より還る声' },
    sessionId: 'deep-sea-session',
    session: { keeperId: shiori.userId, startsAt: '2026-09-27T04:00:00Z' },
    role: 'GM',
    rating: 4,
    openComment: null,
    spoilerComment:
      '終盤のラジオの演出は、事前に音声を用意しておくと盛り上がります。2人だと探索がやや重いので、情報の出し方を調整しました。',
    createdAt: '2026-09-28T12:00:00Z',
    updatedAt: '2026-09-28T12:00:00Z',
  },
] satisfies UserReview[];

/** フォロー中とフォロワーの一覧の見本 */
export const followPeople = {
  following: [
    {
      userId: 'follow-aoi',
      userName: 'aoi_trpg',
      nickname: 'あおい',
      image: null,
    },
  ],
  followers: [
    {
      userId: 'follow-amamiya',
      userName: 'amamiya',
      nickname: '雨宮',
      image: null,
    },
    {
      userId: 'follow-kuro',
      userName: 'kuro_pl',
      nickname: 'kuro',
      image: null,
    },
    {
      userId: 'follow-yuzu',
      userName: 'yuzu_trpg',
      nickname: 'ゆず',
      image: null,
    },
    {
      userId: 'follow-shiomi',
      userName: 'shiomi',
      nickname: '潮見',
      image: null,
    },
  ],
} satisfies FollowPeople;

export const ownUserViewModel: UserViewModel = {
  user: shiori,
  isOwnProfile: true,
  follow: { type: 'own', people: followPeople },
  memberSince: '2026年3月',
  lastLoginDate: '12月1日',
  playStats: getPlayStats(
    playRecords
      .filter(({ sessionPhase }) => sessionPhase === 'COMPLETED')
      .map(({ role, scenario }) => ({
        role,
        systemName: scenario?.systemName ?? null,
      })),
  ),
  playHistory: {
    months: groupPlayRecordsByMonth(playRecords),
    isLimited: false,
  },
  hostedRecruitments: [
    createPublicSession({
      gameSessionId: 'recruitment-lighthouse',
      sessionName: '月蝕の灯台守 新規PL募集',
      scenarioName: '月蝕の灯台守',
      sessionDescription:
        '初めての方も歓迎です。キャラ作成から一緒にやります。ボイセで、雰囲気重視のゆったり進行です。',
      systemName: cthulhu,
      organizerName: shiori.nickname,
      isBeginnerFriendly: true,
      scheduleDate: '2026-12-13',
      schedulePhase: 'CONFIRMED',
      participantCount: 1,
      maxPlayer: 3,
      remainingSeatCount: 2,
      minPlaytime: 240,
      maxPlaytime: 240,
    }),
    createPublicSession({
      gameSessionId: 'recruitment-cafe',
      sessionName: 'ひだまりの喫茶店 2人用',
      scenarioName: 'ひだまりの喫茶店',
      sessionDescription:
        '1名決まったので、もう1名を募集しています。日程は参加が決まってから調整します。',
      systemName: emoklore,
      organizerName: shiori.nickname,
      sessionPhase: 'PREPARATION',
      isBeginnerFriendly: true,
      isKeeperUndecided: true,
      participantCount: 1,
      maxPlayer: 2,
      remainingSeatCount: 1,
      minPlaytime: 180,
      maxPlaytime: 180,
    }),
  ],
  reviews,
  reviewCount: reviews.length,
};

export const otherUserViewModel: UserViewModel = {
  ...ownUserViewModel,
  isOwnProfile: false,
  follow: { type: 'other', isLoggedIn: true, isFollowing: false },
};

/** フォローしている主催者。フォロワーのみの募集も並ぶ */
export const followedUserViewModel: UserViewModel = {
  ...otherUserViewModel,
  follow: { type: 'other', isLoggedIn: true, isFollowing: true },
  hostedRecruitments: otherUserViewModel.hostedRecruitments.map(
    (recruitment, index) =>
      index === 0
        ? { ...recruitment, visibility: 'FOLLOWERS_ONLY' as const }
        : recruitment,
  ),
};

export const emptyUserViewModel: UserViewModel = {
  user: {
    userId: 'new-user',
    userName: 'koharu',
    nickname: 'こはる',
    bio: null,
    image: null,
  },
  isOwnProfile: false,
  follow: { type: 'other', isLoggedIn: true, isFollowing: false },
  memberSince: '2026年12月',
  lastLoginDate: null,
  playStats: getPlayStats([]),
  playHistory: { months: [], isLimited: false },
  hostedRecruitments: [],
  reviews: [],
  reviewCount: 0,
};
