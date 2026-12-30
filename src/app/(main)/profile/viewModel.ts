import { isNil } from 'ramda';

import { countOwnChannelTemplates } from './channel-templates/adapter';

import { getCurrentUser } from '@/db/currentUser';
import { Roles } from '@/db/enum';
import { isAuthUnavailable } from '@/lib/authError';
import { formatDateJst } from '@/lib/formatters';
import { createClient } from '@/lib/supabase/server';

/**
 * プロフィール設定に必要なユーザー情報とアカウントの表示情報を取得する。
 * 未ログインなら `guest`、初回の登録を終えていなければ `unregistered` を返す。
 */
export const getProfileViewModel = async () => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (isAuthUnavailable(error)) throw error;
  if (isNil(authUser)) return { status: 'guest' } as const;

  const result = await getCurrentUser();
  if (!result.success) throw result.error;
  if (isNil(result.data)) return { status: 'unregistered' } as const;

  const user = result.data;
  const templateCount = await countOwnChannelTemplates(user.userId);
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
    status: 'registered',
    user,
    // 入口に添える数なので、取得できなくても設定の画面は出す
    channelTemplateCount: templateCount.success ? templateCount.data : null,
    account: {
      discordName: discordName ?? null,
      roleLabel: Roles[user.role].label,
      registeredDate: formatDateJst(user.createdAt),
    },
  } as const;
};

type ProfileAccount = Extract<
  Awaited<ReturnType<typeof getProfileViewModel>>,
  { status: 'registered' }
>['account'];

export type { ProfileAccount };
