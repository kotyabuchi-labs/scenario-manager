import type { ParityScreen } from '../types';

export const screens: ParityScreen[] = [
  ...['about', 'terms', 'privacy'].flatMap((name) =>
    (['guest', 'member'] as const).map((viewer) => ({
      name: `${name}-${viewer}`,
      path: `/${name}`,
      viewer,
    })),
  ),
  // ログインしているのに、利用者を確かめられないとき
  {
    name: 'about-member-failed',
    path: '/about',
    viewer: 'member',
    state: 'failed',
  },
];
