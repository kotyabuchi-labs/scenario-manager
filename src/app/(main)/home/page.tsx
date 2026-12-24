import { HomeDashboard } from './_components/HomeDashboard';
import { HomeGuest } from './_components/HomeGuest';
import { HomeUnavailable } from './_components/HomeUnavailable';
import { getHomeViewModel } from './viewModel';

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ホーム',
  description: 'ダッシュボード',
};

export default async function HomePage() {
  const home = await getHomeViewModel();
  if (home.kind === 'guest') return <HomeGuest />;
  if (home.kind === 'unavailable') return <HomeUnavailable />;
  return <HomeDashboard {...home.data} />;
}
