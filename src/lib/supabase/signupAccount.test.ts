import { describe, expect, it } from 'vitest';

import { getDiscordAccount, getSignupAccount } from './signupAccount';

import type { User, UserIdentity } from '@supabase/supabase-js';

const identity = (
  provider: string,
  data: UserIdentity['identity_data'],
): UserIdentity => ({
  provider,
  id: `${provider}-id`,
  identity_id: `${provider}-identity`,
  user_id: 'auth-1',
  ...(data && { identity_data: data }),
});

const DISCORD = identity('discord', {
  avatar_url: 'https://cdn.discordapp.com/avatars/1/a.png',
  full_name: 'haruka',
  custom_claims: { global_name: 'はるか' },
});
const GOOGLE = identity('google', {
  avatar_url: 'https://lh3.googleusercontent.com/a/photo',
  full_name: '山田 遥',
});

/** user_metadata には、最後に使った Google の値が入っている */
const buildUser = (identities: UserIdentity[]): User => ({
  id: 'auth-1',
  email: 'haruka@example.com',
  app_metadata: {},
  user_metadata: GOOGLE.identity_data ?? {},
  aud: 'authenticated',
  created_at: '2027-01-01T00:00:00Z',
  identities,
});

describe('連携しているDiscordのアカウント', () => {
  it('最後にGoogleでログインしていても、Discordの名前・画像を返す', () => {
    expect(getDiscordAccount(buildUser([GOOGLE, DISCORD]))).toEqual({
      id: 'discord-id',
      userName: 'haruka',
      displayName: 'はるか',
      avatarUrl: 'https://cdn.discordapp.com/avatars/1/a.png',
    });
  });

  it('連携していなければ null にする', () => {
    expect(getDiscordAccount(buildUser([GOOGLE]))).toBeNull();
  });

  it('表示名を決めていない人は、ユーザー名を表示名にする', () => {
    for (const custom_claims of [undefined, { global_name: null }])
      expect(
        getDiscordAccount(
          buildUser([
            identity('discord', { full_name: 'haruka', custom_claims }),
          ]),
        ),
      ).toMatchObject({ displayName: 'haruka', avatarUrl: null });
  });
});

describe('登録していない人のアカウント', () => {
  it('Googleの人には、名前と画像を渡さずメールアドレスだけを渡す', () => {
    expect(getSignupAccount(buildUser([GOOGLE]))).toEqual({
      provider: 'google',
      accountName: 'haruka@example.com',
      userName: '',
      displayName: '',
      avatarUrl: null,
      discordId: null,
    });
  });

  it('Discordの人には、ユーザー名・表示名・画像を渡す', () => {
    expect(getSignupAccount(buildUser([DISCORD]))).toMatchObject({
      provider: 'discord',
      accountName: 'haruka',
      userName: 'haruka',
      displayName: 'はるか',
      discordId: 'discord-id',
    });
  });
});
