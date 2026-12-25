import type { UserSummary } from '../actions';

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
