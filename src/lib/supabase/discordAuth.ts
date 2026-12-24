import type { User } from '@supabase/supabase-js';

type JsonLike = Record<string, unknown>;

/** 初回の登録の初期値に使う、Discord のアカウントの情報。 */
type DiscordMeta = {
  discordId: string;
  avatarUrl: string | null;
  /** ユーザー名（ハンドル） */
  userName: string | null;
  displayName: string | null;
};

/**
 * Supabase Auth の Discord identity から Discord のユーザーID（Snowflake）を抽出する。
 */
export const getDiscordAccountIdFromAuthUser = (
  authUser: User,
): string | null => {
  const discordIdentity = authUser.identities?.find(
    (identity) => identity.provider === 'discord',
  );

  if (!discordIdentity) {
    return null;
  }

  const identityRecord = discordIdentity as unknown as JsonLike;
  const providerId = identityRecord.provider_id;
  if (typeof providerId === 'string' && providerId.length > 0) {
    return providerId;
  }

  const identityData = identityRecord.identity_data as JsonLike | undefined;
  const sub = identityData?.sub;
  if (typeof sub === 'string' && sub.length > 0) {
    return sub;
  }

  return null;
};

/** Supabase Auth の利用者から、Discord のユーザー名・表示名・アイコンを取り出す。 */
export const getDiscordMeta = (authUser: User): DiscordMeta => {
  const { avatar_url, full_name, custom_claims } = authUser.user_metadata;
  const userName = full_name || null;
  return {
    discordId: getDiscordAccountIdFromAuthUser(authUser) ?? authUser.id,
    avatarUrl: avatar_url ?? null,
    userName,
    displayName: custom_claims?.global_name || userName,
  };
};

export type { DiscordMeta };
