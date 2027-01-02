import type { ParityScreen } from '../types';

const DOCUMENTS = [
  { name: 'about', shows: '利用規約を見る' },
  { name: 'terms', shows: '禁止事項' },
  { name: 'privacy', shows: 'プライバシーポリシー' },
];

export const screens: ParityScreen[] = [
  ...DOCUMENTS.flatMap(({ name, shows }) =>
    (['guest', 'member'] as const).map((viewer) => ({
      name: `${name}-${viewer}`,
      path: `/${name}`,
      shows,
      viewer,
    })),
  ),
  // ログインしているのに、利用者を確かめられないとき
  {
    name: 'about-member-failed',
    path: '/about',
    shows: '利用規約を見る',
    viewer: 'member',
    state: 'failed',
  },
];
