import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import { anonymousStorageState, signInFixtureActor } from './authState';
import { fixtureActorSchema } from './fixtureSchema';
import { fixtureUserName } from './fixtureUserName';

import { randomBytes, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { Database } from '../../src/db/types';
import type { AuthenticatedActor } from './authState';
import type { FixtureJournal } from './fixtureManifest';
import type { FixtureResource } from './fixtureSchema';

const prepareActorFactory = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  await assertFixtureConnection(connection);
  if (!isDeepStrictEqual(journal.owner.lease, connection.lease))
    throw new Error('actor journalが現在の所有環境と一致しません。');
  const admin = createClient<Database>(
    connection.manifest.apiUrl,
    connection.serviceRoleKey,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    },
  );
  const create = async (kind: AuthenticatedActor['kind']) => {
    const authUserId = randomUUID();
    const appUserId = ulid();
    const identity = fixtureActorSchema.parse({ kind, authUserId, appUserId });
    if (identity.kind === 'anonymous')
      throw new Error('認証actorの種類が不正です。');
    const credentials = {
      email: `e2e-${authUserId}@example.test`,
      password: `${randomBytes(32).toString('base64url')}Aa1!`,
    };
    const authResource: FixtureResource = { kind: 'auth-user', id: authUserId };
    await journal.reserve(authResource);
    const auth = await admin.auth.admin.createUser({
      id: authUserId,
      ...credentials,
      email_confirm: true,
      app_metadata: { e2e_fixture_owner: journal.ownerTag },
    });
    if (!isNil(auth.error) || auth.data.user?.id !== authUserId)
      throw new Error('fixtureのAuthユーザー作成に失敗しました。');
    await journal.record(authResource);
    const userResource: FixtureResource = {
      kind: 'users',
      id: appUserId,
      authUserId,
    };
    await journal.reserve(userResource);
    const row: Database['public']['Tables']['users']['Insert'] = {
      user_id: appUserId,
      auth_user_id: authUserId,
      user_name: fixtureUserName(appUserId),
      nickname: `E2E ${kind}`,
      role: kind === 'moderator' ? 'MODERATOR' : 'MEMBER',
    };
    const user = await admin
      .from('users')
      .insert(row)
      .select('user_id, auth_user_id, role')
      .single();
    if (
      !isNil(user.error) ||
      user.data?.user_id !== appUserId ||
      user.data.auth_user_id !== authUserId ||
      user.data.role !== row.role
    )
      throw new Error('fixtureのアプリユーザー作成に失敗しました。');
    await journal.record(userResource);
    return signInFixtureActor(
      connection,
      identity,
      credentials,
      journal.ownerTag,
    );
  };
  return {
    create,
    anonymous: () => ({
      identity: fixtureActorSchema.parse({ kind: 'anonymous' }),
      client: createClient<Database>(
        connection.manifest.apiUrl,
        connection.anonKey,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
            detectSessionInUrl: false,
          },
        },
      ),
      storageState: anonymousStorageState,
    }),
  };
};

/** case専用の日程用actorを作り、利用者JWTの対応を確認する。 */
export const createCaseActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create, anonymous } = await prepareActorFactory(connection, journal);
  return {
    'creator-only': await create('creator-only'),
    'keeper-only': await create('keeper-only'),
    'confirmed-player': await create('confirmed-player'),
    outsider: await create('outsider'),
    anonymous: anonymous(),
  };
};

/** 申請者と第三者を別々の所有ユーザーとして作る。 */
export const createApplicationActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create, anonymous } = await prepareActorFactory(connection, journal);
  return {
    'creator-only': await create('creator-only'),
    applicant: await create('applicant'),
    'confirmed-player': await create('confirmed-player'),
    outsider: await create('outsider'),
    anonymous: anonymous(),
  };
};

/** 投稿者と投票者の2人だけを、投票caseに作る。 */
export const createFeedbackVoteActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create } = await prepareActorFactory(connection, journal);
  return {
    'creator-only': await create('creator-only'),
    outsider: await create('outsider'),
  };
};

/** 要素つきの投稿のisolatedのcaseで、投稿者・ほかの利用者・運営の3人を作る。 */
export const createFeedbackElementActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create } = await prepareActorFactory(connection, journal);
  return {
    'creator-only': await create('creator-only'),
    outsider: await create('outsider'),
    moderator: await create('moderator'),
  };
};

/** 通知のcaseで、セッションとフィードバックの両方の出来事に関わる6人を作る。 */
export const createNotificationActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create, anonymous } = await prepareActorFactory(connection, journal);
  return {
    'creator-only': await create('creator-only'),
    'keeper-only': await create('keeper-only'),
    applicant: await create('applicant'),
    'confirmed-player': await create('confirmed-player'),
    outsider: await create('outsider'),
    moderator: await create('moderator'),
    anonymous: anonymous(),
  };
};

/** 通知の画面とベルのisolatedのcaseで、通知の受け手と、通知を作った相手の2人を作る。 */
export const createNotificationInboxActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create } = await prepareActorFactory(connection, journal);
  return {
    applicant: await create('applicant'),
    'keeper-only': await create('keeper-only'),
  };
};

/** シナリオの登録のisolatedのcaseで、登録する1人を作る。 */
export const createScenarioCreateActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create } = await prepareActorFactory(connection, journal);
  return { 'creator-only': await create('creator-only') };
};

/** 募集から完了までを通すisolatedのcaseで、GMになる作成者と、参加するプレイヤーの2人を作る。 */
export const createSessionJourneyActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create } = await prepareActorFactory(connection, journal);
  return {
    'creator-only': await create('creator-only'),
    applicant: await create('applicant'),
  };
};

type SessionJourneyActors = Awaited<
  ReturnType<typeof createSessionJourneyActors>
>;
type ScenarioCreateActors = Awaited<
  ReturnType<typeof createScenarioCreateActors>
>;
type FeedbackVoteActors = Awaited<ReturnType<typeof createFeedbackVoteActors>>;
type FeedbackElementActors = Awaited<
  ReturnType<typeof createFeedbackElementActors>
>;
type CaseActors = Awaited<ReturnType<typeof createCaseActors>>;
type ApplicationActors = Awaited<ReturnType<typeof createApplicationActors>>;
type NotificationActors = Awaited<ReturnType<typeof createNotificationActors>>;
type NotificationInboxActors = Awaited<
  ReturnType<typeof createNotificationInboxActors>
>;
export type {
  ApplicationActors,
  CaseActors,
  FeedbackElementActors,
  FeedbackVoteActors,
  NotificationActors,
  NotificationInboxActors,
  ScenarioCreateActors,
  SessionJourneyActors,
};
