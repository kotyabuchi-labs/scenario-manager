import { isNil } from 'ramda';
import { z } from 'zod';

import type { User } from '@supabase/supabase-js';
import type { LoginProvider } from '@/lib/loginProvider';

/** 認証を終え、まだ登録していない人のアカウント。初回の登録の初期値と手順に使う。 */
type SignupAccount = {
  provider: LoginProvider;
  /** いま使っているアカウントを本人が見分けるための名前（Discord はユーザー名、Google はメールアドレス） */
  accountName: string | null;
  /** 欄の初期値。Google の名前は本名のことが多いので入れない */
  userName: string;
  displayName: string;
  avatarUrl: string | null;
  discordId: string | null;
};

type DiscordAccount = {
  id: string;
  /** ユーザー名（ハンドル） */
  userName: string | null;
  displayName: string | null;
  avatarUrl: string | null;
};

type LoginMethods = Record<
  LoginProvider,
  { accountName: string | null } | null
>;

const text = z.string().min(1).nullable().catch(null);

/** 認証のたびに Discord から取り直される、identity の中身 */
const discordIdentityDataSchema = z.object({
  avatar_url: text,
  full_name: text,
  custom_claims: z.object({ global_name: text }).catch({ global_name: null }),
});

/**
 * 連携している Discord のアカウント。連携していなければ null。
 * `user_metadata` は最後に使ったログイン方法の値で上書きされるので、identity から読む。
 */
export const getDiscordAccount = (authUser: User): DiscordAccount | null => {
  const identity = authUser.identities?.find(
    ({ provider }) => provider === 'discord',
  );
  if (isNil(identity)) return null;

  const data = discordIdentityDataSchema.parse(identity.identity_data ?? {});
  return {
    id: identity.id,
    userName: data.full_name,
    displayName: data.custom_claims.global_name ?? data.full_name,
    avatarUrl: data.avatar_url,
  };
};

/**
 * 連携しているログイン方法と、本人が見分けるためのアカウント名（Discord は表示名、Google はメールアドレス）。
 * 連携していなければ null、名前が届いていなければ `accountName` を null にする。
 */
export const getLoginMethods = (authUser: User): LoginMethods => {
  const discord = getDiscordAccount(authUser);
  const google = authUser.identities?.find(
    ({ provider }) => provider === 'google',
  );
  return {
    discord: isNil(discord) ? null : { accountName: discord.displayName },
    google: isNil(google)
      ? null
      : { accountName: text.parse(google.identity_data?.email) },
  };
};

/** 登録していない人が使っているアカウント。 */
export const getSignupAccount = (authUser: User): SignupAccount => {
  const discord = getDiscordAccount(authUser);
  return {
    provider: discord ? 'discord' : 'google',
    accountName: discord ? discord.userName : (authUser.email ?? null),
    userName: discord?.userName ?? '',
    displayName: discord?.displayName ?? '',
    avatarUrl: discord?.avatarUrl ?? null,
    discordId: discord?.id ?? null,
  };
};

export type { LoginMethods, SignupAccount };
