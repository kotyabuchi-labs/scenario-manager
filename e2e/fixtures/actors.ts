import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import { anonymousStorageState, signInFixtureActor } from './authState';
import { linkFixtureDiscord } from './discordIdentity';
import { fixtureActorSchema } from './fixtureSchema';
import { fixtureUserName } from './fixtureUserName';
import { createOwnedRows } from './ownedRow';

import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { Database } from '../../src/db/types';
import type { AuthenticatedActor } from './authState';
import type { FixtureJournal } from './fixtureManifest';

type FixtureUser = Awaited<ReturnType<typeof signInFixtureActor>>;

/**
 * 1つが失敗しても、始めた要求が全部終わってから失敗にする。
 * 途中で抜けると、後始末が見終わったあとにユーザーができて残るため。
 */
const allDone = async <T>(tasks: Promise<T>[]): Promise<T[]> => {
  await Promise.allSettled(tasks);
  return Promise.all(tasks);
};

/** Discord の利用者の番号（数字だけ）。利用者ごとに重ならないようにする */
const DISCORD_ID_DIGITS = 18;
const fixtureDiscordId = () =>
  Array.from({ length: DISCORD_ID_DIGITS }, (_, index) =>
    randomInt(index === 0 ? 1 : 0, 10),
  ).join('');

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
  /**
   * 渡した役割の利用者を、別々のAuthユーザーとして作り、それぞれ本物のJWTでログインする。
   * 作成とログインはパスワードのハッシュ計算に時間がかかるので、全員ぶんを同時に進める。
   */
  const create = async <Kind extends AuthenticatedActor['kind']>(
    ...kinds: Kind[]
  ): Promise<Record<Kind, FixtureUser>> => {
    const drafts = kinds.map((kind) => {
      const authUserId = randomUUID();
      const appUserId = ulid();
      const identity = fixtureActorSchema.parse({
        kind,
        authUserId,
        appUserId,
      });
      if (identity.kind === 'anonymous')
        throw new Error('認証actorの種類が不正です。');
      return {
        kind,
        identity,
        credentials: {
          email: `e2e-${authUserId}@example.test`,
          password: `${randomBytes(32).toString('base64url')}Aa1!`,
        },
        auth: { kind: 'auth-user', id: authUserId } as const,
        user: { kind: 'users', id: appUserId, authUserId } as const,
        row: {
          user_id: appUserId,
          auth_user_id: authUserId,
          discord_account_id: fixtureDiscordId(),
          user_name: fixtureUserName(appUserId),
          nickname: `E2E ${kind}`,
          role: kind === 'moderator' ? 'MODERATOR' : 'MEMBER',
        } satisfies Database['public']['Tables']['users']['Insert'],
      };
    });
    await journal.reserve(...drafts.map(({ auth }) => auth));
    await allDone(
      drafts.map(async ({ identity: { authUserId }, credentials }) => {
        const { data, error } = await admin.auth.admin.createUser({
          id: authUserId,
          ...credentials,
          email_confirm: true,
          app_metadata: { e2e_fixture_owner: journal.ownerTag },
        });
        if (!isNil(error) || data.user?.id !== authUserId)
          throw new Error('fixtureのAuthユーザー作成に失敗しました。');
      }),
    );
    await journal.record(...drafts.map(({ auth }) => auth));
    await createOwnedRows(
      journal,
      drafts.map(({ user }) => user),
      () =>
        admin
          .from('users')
          .insert(drafts.map(({ row }) => row))
          .select('user_id, auth_user_id, role'),
      drafts.map(({ row: { user_id, auth_user_id, role } }) => ({
        user_id,
        auth_user_id,
        role,
      })),
      'fixtureのアプリユーザー作成に失敗しました。',
    );
    const actors = await allDone(
      drafts.map(({ identity, credentials }) =>
        signInFixtureActor(connection, identity, credentials, journal.ownerTag),
      ),
    );
    return Object.fromEntries(
      drafts.map(({ kind }, index) => [kind, actors[index]]),
    ) as Record<Kind, FixtureUser>;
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
    ...(await create(
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'outsider',
    )),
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
    ...(await create(
      'creator-only',
      'applicant',
      'confirmed-player',
      'outsider',
    )),
    anonymous: anonymous(),
  };
};

/** 投稿者と投票者の2人だけを、投票caseに作る。 */
export const createFeedbackVoteActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create } = await prepareActorFactory(connection, journal);
  return create('creator-only', 'outsider');
};

/** 要素つきの投稿のisolatedのcaseで、投稿者・ほかの利用者・運営の3人を作る。 */
export const createFeedbackElementActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create } = await prepareActorFactory(connection, journal);
  return create('creator-only', 'outsider', 'moderator');
};

/** 通知のcaseで、セッションとフィードバックの両方の出来事に関わる6人を作る。 */
export const createNotificationActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create, anonymous } = await prepareActorFactory(connection, journal);
  return {
    ...(await create(
      'creator-only',
      'keeper-only',
      'applicant',
      'confirmed-player',
      'outsider',
      'moderator',
    )),
    anonymous: anonymous(),
  };
};

/** 通知とDM設定のisolatedのcaseで、Discordを連携した通知の受け手と、通知を作った相手の2人を作る。 */
export const createNotificationInboxActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create } = await prepareActorFactory(connection, journal);
  const actors = await create('applicant', 'keeper-only');
  await linkFixtureDiscord(connection, actors.applicant.identity.authUserId);
  return actors;
};

/** シナリオの登録のisolatedのcaseで、登録する1人を作る。 */
export const createScenarioCreateActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create } = await prepareActorFactory(connection, journal);
  return create('creator-only');
};

/** 募集から完了までを通すisolatedのcaseで、GMになる作成者と、参加するプレイヤーの2人を作る。 */
export const createSessionJourneyActors = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
) => {
  const { create } = await prepareActorFactory(connection, journal);
  return create('creator-only', 'applicant');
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
