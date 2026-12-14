import type { UserSummary } from '../actions';
import type { SystemSummary } from '../interface';
import type { SessionFormInput } from '../schema';

export const mockSystems: SystemSummary[] = [
  { systemId: '01HSYSTEM00000000001AA', name: 'クトゥルフ神話TRPG' },
  { systemId: '01HSYSTEM00000000002BB', name: 'ソード・ワールド2.5' },
];

export const filledSessionValues = {
  sessionName: '深海卓 第2回',
  sessionDescription:
    '第1回の続きから。前回参加していない方も、ハンドアウトを読めば合流できます。ボイスセッション、ココフォリア使用。',
  scheduleType: 'specify',
  scheduleCandidates: [
    { from: '2026-12-06T20:00', to: '2026-12-07T00:00' },
    { from: '2026-12-13T20:00' },
  ],
  recruitedPlayerCount: 1,
  tools: 'Discord + ココフォリア',
  isBeginnerFriendly: true,
  visibility: 'PUBLIC',
  creatorParticipantType: 'KEEPER',
} satisfies Partial<SessionFormInput>;

/** メンバー検索で候補に出すユーザー */
export const mockUserSummaries: UserSummary[] = [
  {
    user_id: '01J00000000000000000000001',
    user_name: 'amamiya',
    nickname: '雨宮',
    image: '/storybook/avatar-haruka.jpg',
  },
  {
    user_id: '01J00000000000000000000002',
    user_name: 'kuro',
    nickname: 'kuro',
    image: null,
  },
  {
    user_id: '01J00000000000000000000003',
    user_name: 'ren_trpg',
    nickname: 'れん',
    image: '/storybook/avatar-ren.jpg',
  },
];
