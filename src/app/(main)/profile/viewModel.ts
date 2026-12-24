import { redirect } from 'next/navigation';
import { isNil } from 'ramda';

import { getCurrentUser } from '@/db/currentUser';
import { Roles } from '@/db/enum';
import { formatDateJst } from '@/lib/formatters';
import { createClient } from '@/lib/supabase/server';

/** プロフィール設定に必要なユーザー情報とアカウントの表示情報を取得する。 */
export const getProfileViewModel = async () => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (isNil(authUser)) return null;

  const result = await getCurrentUser();
  if (!result.success) throw result.error;
  if (isNil(result.data)) redirect('/');

  const user = result.data;
  const metadata = authUser.user_metadata;
  const discordNames: unknown[] = [
    metadata.custom_claims?.global_name,
    metadata.full_name,
    metadata.name,
  ];
  const discordName = discordNames.find(
    (name): name is string => typeof name === 'string' && name.trim() !== '',
  );

  return {
    user,
    account: {
      discordName: discordName ?? null,
      roleLabel: Roles[user.role].label,
      registeredDate: formatDateJst(user.createdAt),
    },
  };
};

type ProfileAccount = NonNullable<
  Awaited<ReturnType<typeof getProfileViewModel>>
>['account'];

export type { ProfileAccount };
