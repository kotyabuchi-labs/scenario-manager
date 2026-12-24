import { HomeDashboard } from './_components/HomeDashboard';
import { HomeGuest } from './_components/HomeGuest';
import { getHomeViewModel } from './viewModel';

import { VIEWER_UNAVAILABLE_MESSAGE } from '@/lib/authError';

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ホーム',
  description: 'ダッシュボード',
};

export default async function HomePage() {
  const home = await getHomeViewModel();
  if (home.kind === 'guest') return <HomeGuest />;
  // 同じ階層の error.tsx に、確認できなかったことと再試行を出させる
  if (home.kind === 'unavailable') throw new Error(VIEWER_UNAVAILABLE_MESSAGE);
  return <HomeDashboard {...home.data} />;
}
