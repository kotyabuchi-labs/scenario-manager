import { isNil } from 'ramda';

import { LandingPage } from './_components/landing';

import { createClient } from '@/lib/supabase/server';

export const metadata = {
  title: 'シナプレ管理くん',
  description: 'TRPGセッションをもっと快適に。',
};

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <LandingPage isAuthenticated={!isNil(user)} />;
}
