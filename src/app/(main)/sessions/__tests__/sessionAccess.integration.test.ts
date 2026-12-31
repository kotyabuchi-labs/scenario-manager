import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import { fixtureUserName } from '../../../../../e2e/fixtures/fixtureUserName';
import { buildPublicListUrl } from '../listQueries';
import { withdrawFromSession } from '../participantAdapter';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { createIntegrationAdminClient } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import {
  noticesOf,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import {
  confirmedOn,
  KEEPER,
  PLAYER,
  participant,
  requestAs,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';
import { buildNotificationView } from '@/app/(main)/notifications/buildNotificationView';
import {
  applyToSessionAction,
  removeParticipantAction,
} from '@/app/(main)/sessions/[id]/actions';
import { SessionNotFoundError } from '@/app/(main)/sessions/[id]/adapter';
import { loadSessionDetailView } from '@/app/(main)/sessions/[id]/viewModel';
import { setFollowAction } from '@/app/(main)/users/[id]/follow/actions';
import { getUserViewModel } from '@/app/(main)/users/[id]/viewModel';
import { GET as searchSessions } from '@/app/api/sessions/search/route';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { RelatedSessionSeed } from '../../../../../e2e/fixtures/scenarioSearch';
import type { PublicSession, SearchResult } from '../interface';

const DETAIL = 'page:src/app/(main)/sessions/(browse)/[id]/page.tsx';
const RECRUITMENT = 'page:src/app/(main)/recruitments/[id]/page.tsx';
const HISTORY = 'page:src/app/(main)/sessions/history/[id]/page.tsx';
const SEARCH = 'api:src/app/api/sessions/search/route.ts#GET';

/** 行のポリシーが書き込みを拒否したときの Postgres のコード */
const INSUFFICIENT_PRIVILEGE = '42501';

const FOLLOWERS_ONLY = {
  visibility: 'FOLLOWERS_ONLY',
} as const satisfies Partial<RelatedSessionSeed>;
const LINK_ONLY = {
  visibility: 'LINK_ONLY',
} as const satisfies Partial<RelatedSessionSeed>;
/** 開くセッションの ID を DB に伝えるヘッダー */
const SESSION_ID_HEADER = 'x-session-id';

const SESSIONS: readonly RelatedSessionSeed[] = [
  { session_name: '公開', participants: [] },
  { session_name: '限定で参加者なし', participants: [], ...FOLLOWERS_ONLY },
  {
    session_name: '限定で参加が確定',
    participants: [
      KEEPER,
      PLAYER,
      participant('outsider', 'PLAYER', 'WITHDRAWN'),
    ],
    ...FOLLOWERS_ONLY,
  },
  {
    session_name: '限定で承認待ち',
    participants: [participant('confirmed-player', 'PLAYER', 'PENDING')],
    ...FOLLOWERS_ONLY,
  },
  // GM は、参加者の行の状態によらず読める。
  {
    session_name: '限定でGMの参加の行だけ辞退',
    participants: [participant('keeper-only', 'KEEPER', 'WITHDRAWN')],
    ...FOLLOWERS_ONLY,
  },
];
const READABLE_SESSIONS = {
  anonymous: ['公開'],
  'creator-only': SESSIONS.map(({ session_name }) => session_name),
  'keeper-only': ['公開', '限定で参加が確定', '限定でGMの参加の行だけ辞退'],
  'confirmed-player': ['公開', '限定で参加が確定', '限定で承認待ち'],
  // 関係の無いセッションも、辞退したセッションも読めない。
  outsider: ['公開'],
} as const;
// リンクは、読める人のうち主催者と参加が確定した人だけに返る（sessions.decision.detail-links-members-only）。
const LINKED_SESSIONS = {
  anonymous: [],
  'creator-only': SESSIONS.map(({ session_name }) => session_name),
  'keeper-only': ['限定で参加が確定', '限定でGMの参加の行だけ辞退'],
  'confirmed-player': ['限定で参加が確定'],
  outsider: [],
} as const;

/** outsider を参加者から外し、外れたセッションの3種類の通知から移る先を読む関数を返す。 */
const hrefsAfterRemoval = async (
  fixture: ScenarioSearchIntegrationFixture,
  name: string,
) => {
  const { sessionId, as } = sessionReader(fixture, name);
  const outsiderId = fixture.actors.outsider.identity.appUserId;
  const removed = await as('creator-only', () =>
    removeParticipantAction(sessionId, outsiderId, { message: '' }),
  );
  expect(removed.success).toBe(true);
  // 通知を作る操作はそれぞれの統合テストが確かめるので、残りの2種類は行だけを足す
  const { error } = await createIntegrationAdminClient()
    .from('notifications')
    .insert(
      (['APPLICATION_REJECTED', 'KEEPER_REPLACED'] as const).map((type) => ({
        recipient_id: outsiderId,
        session_id: sessionId,
        type,
      })),
    );
  expect(error).toBeNull();
  return async () =>
    (await noticesOf(fixture, name, 'outsider')).map(
      (item) => buildNotificationView(item)?.href,
    );
};

describe.sequential('セッションの閲覧の範囲', () => {
  for (const variant of [
    'anonymous',
    'creator-only',
    'keeper-only',
    'confirmed-player',
    'outsider',
  ] as const)
    test(
      `全体公開は誰でも、フォロワーのみは作成者・GM・辞退していない参加者だけが読める（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-access-read', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          SESSIONS,
          async ({ actors, search, journal }, evidence) => {
            const expected = [...READABLE_SESSIONS[variant]].sort();
            const { client } = actors[variant];
            const ids = [...search.sessionIdByName.values()];

            const direct = await client
              .from('game_sessions')
              .select('session_name')
              .in('game_session_id', ids);
            expect(direct.error).toBeNull();
            expect(
              direct.data?.map(({ session_name }) => session_name).sort(),
            ).toEqual(expected);

            const embedded = await client
              .from('scenarios')
              .select('sessions:game_sessions(session_name)')
              .in('scenario_id', [...search.nameById.keys()])
              .single();
            expect(embedded.error).toBeNull();
            expect(
              embedded.data?.sessions
                .map(({ session_name }) => session_name)
                .sort(),
            ).toEqual(expected);

            const opened: string[] = [];
            for (const [name, id] of search.sessionIdByName) {
              const detail = await withIntegrationRequest(
                actors[variant],
                journal.ownerTag,
                () => loadSessionDetailView(id),
              );
              if (detail.success) {
                expect(detail.data.session.sessionName).toBe(name);
                opened.push(name);
              } else expect(detail.error).toBeInstanceOf(SessionNotFoundError);
            }
            expect(opened.sort()).toEqual(expected);
            completeIntegrationCheck(evidence, DETAIL, 'authorization');
          },
        );
      },
    );

  // 画面の部品は、登録の収集では解決できないスタイルを読むので、テストの中で読み込む。
  // isRouteOnly は、ID の形だけを見て、取得を子の Server Component に任せるページ。
  const PAGES = [
    {
      target: DETAIL,
      isRouteOnly: true,
      load: () => import('@/app/(main)/sessions/(browse)/[id]/page'),
    },
    {
      target: RECRUITMENT,
      isRouteOnly: true,
      load: () => import('@/app/(main)/recruitments/[id]/page'),
    },
    {
      target: HISTORY,
      isRouteOnly: false,
      load: () => import('@/app/(main)/sessions/history/[id]/page'),
    },
  ];

  for (const variant of [
    'anonymous',
    'creator-only',
    'keeper-only',
    'confirmed-player',
    'outsider',
  ] as const)
    test(
      `参加者は読める人に、リンクは主催者と参加が確定した人にだけ返る（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-access-children',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          // どのセッションにも参加者とリンクを付け、返るべきときに空でないことを確かめる。
          SESSIONS.map((session) => ({
            ...session,
            participants: [
              ...session.participants,
              // 作成者の参加の行は、作成者以外が読める範囲を変えない。
              participant('creator-only'),
            ],
            links: [session.session_name],
          })),
          async ({ actors, search }, evidence) => {
            const { client } = actors[variant];
            const nameById = new Map(
              [...search.sessionIdByName].map(([name, id]) => [id, name]),
            );
            const ids = [...nameById.keys()];
            const namesOf = (rows: readonly { session_id: string }[] | null) =>
              [
                ...new Set(rows?.map((row) => nameById.get(row.session_id))),
              ].sort();
            const expected = [...READABLE_SESSIONS[variant]].sort();

            const participants = await client
              .from('session_participants')
              .select('session_id')
              .in('session_id', ids);
            expect(participants.error).toBeNull();
            expect(namesOf(participants.data)).toEqual(expected);

            const embedded = await client
              .from('users')
              .select('participants:session_participants(session_id)')
              .in('participants.session_id', ids);
            expect(embedded.error).toBeNull();
            expect(
              namesOf(
                embedded.data?.flatMap((user) => user.participants) ?? [],
              ),
            ).toEqual(expected);

            const links = await client
              .from('session_links')
              .select('session_id, label')
              .in('session_id', ids);
            expect(links.error).toBeNull();
            const linked = [...LINKED_SESSIONS[variant]].sort();
            expect(namesOf(links.data)).toEqual(linked);
            expect(links.data?.map(({ label }) => label).sort()).toEqual(
              linked,
            );
            completeIntegrationCheck(evidence, DETAIL, 'authorization');
          },
        );
      },
    );

  test(
    '読めないフォロワーのみのセッションには申請できず、読めないままになる',
    {
      meta: {
        ledger: {
          caseId: 'session-access-apply-denied',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'outsider',
        [{ session_name: '限定', participants: [], ...FOLLOWERS_ONLY }],
        async ({ actors, search }, evidence) => {
          const [sessionId] = search.sessionIdByName.values();
          if (isNil(sessionId))
            throw new Error('申請するセッションを作っていません。');
          const { client, identity } = actors.outsider;
          const applied = await client.from('session_participants').insert({
            session_id: sessionId,
            user_id: identity.appUserId,
            participant_type: 'PLAYER',
            participant_status: 'PENDING',
          });
          expect(applied.error?.code).toBe(INSUFFICIENT_PRIVILEGE);

          const session = await client
            .from('game_sessions')
            .select('session_name')
            .eq('game_session_id', sessionId);
          expect(session).toMatchObject({ error: null, data: [] });
          // 行が作られていないことは、読める作成者の側で確かめる。
          const rows = await actors['creator-only'].client
            .from('session_participants')
            .select('user_id')
            .eq('session_id', sessionId);
          expect(rows).toMatchObject({ error: null, data: [] });
          completeIntegrationCheck(evidence, DETAIL, 'authorization');
        },
      );
    },
  );

  test(
    'フォロワーのみのセッションの参加者は辞退でき、そのあとは読むことも申請し直すこともできなくなる',
    {
      meta: {
        ledger: {
          caseId: 'session-access-withdraw',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'confirmed-player',
        [
          {
            session_name: '限定',
            participants: [PLAYER],
            links: ['限定'],
            ...FOLLOWERS_ONLY,
          },
        ],
        async ({ actors, search, journal }, evidence) => {
          const [sessionId] = search.sessionIdByName.values();
          if (isNil(sessionId))
            throw new Error('辞退するセッションを作っていません。');
          const actor = actors['confirmed-player'];
          const result = await withIntegrationRequest(
            actor,
            journal.ownerTag,
            () => withdrawFromSession(sessionId, actor.identity.appUserId),
          );
          expect(result.success).toBe(true);

          const saved = await actors['creator-only'].client
            .from('session_participants')
            .select('participant_status')
            .eq('session_id', sessionId);
          expect(saved.data).toEqual([{ participant_status: 'WITHDRAWN' }]);

          const [session, participants, links] = await Promise.all([
            actor.client
              .from('game_sessions')
              .select('session_name')
              .eq('game_session_id', sessionId),
            actor.client
              .from('session_participants')
              .select('user_id')
              .eq('session_id', sessionId),
            actor.client
              .from('session_links')
              .select('label')
              .eq('session_id', sessionId),
          ]);
          for (const rows of [session, participants, links])
            expect(rows).toMatchObject({ error: null, data: [] });

          // 辞退した参加を申請中に戻して、読めるようになることもできない。
          await actor.client
            .from('session_participants')
            .update({ participant_status: 'PENDING' })
            .eq('session_id', sessionId)
            .eq('user_id', actor.identity.appUserId);
          const reapplied = await actors['creator-only'].client
            .from('session_participants')
            .select('participant_status')
            .eq('session_id', sessionId);
          expect(reapplied.data).toEqual([{ participant_status: 'WITHDRAWN' }]);
          completeIntegrationCheck(evidence, DETAIL, 'authorization');
        },
      );
    },
  );

  test(
    'フォロワーのみのセッションは、GM（決まっていなければ作成者）をフォローしている間だけ読めて申請でき、フォローをやめると読めなくなる',
    {
      meta: {
        ledger: {
          caseId: 'session-access-followers',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'outsider',
        [
          {
            session_name: 'GMがいる限定',
            participants: [KEEPER],
            ...FOLLOWERS_ONLY,
          },
          {
            session_name: 'GMがいる限定に申請',
            participants: [KEEPER],
            ...FOLLOWERS_ONLY,
          },
          {
            session_name: 'GMが未定の限定',
            participants: [],
            ...FOLLOWERS_ONLY,
          },
          {
            session_name: 'GMが未定の限定に申請',
            participants: [],
            ...FOLLOWERS_ONLY,
          },
        ],
        async (fixture, evidence) => {
          const { actors, search, journal } = fixture;
          const { client, identity } = actors.outsider;
          const setFollow = async (
            person: 'keeper-only' | 'creator-only',
            isFollowing: boolean,
          ) => {
            const result = await withIntegrationRequest(
              actors.outsider,
              journal.ownerTag,
              () =>
                setFollowAction(actors[person].identity.appUserId, isFollowing),
            );
            expect(result.success).toBe(true);
          };
          /** 表・参加者の表・詳細の画面のどれでも同じ範囲になることを確かめ、読めたセッションの名前を返す。 */
          const readable = async () => {
            const names: string[] = [];
            for (const [name, id] of search.sessionIdByName) {
              const [session, participants, detail] = await Promise.all([
                client
                  .from('game_sessions')
                  .select('session_name')
                  .eq('game_session_id', id),
                client
                  .from('session_participants')
                  .select('user_id')
                  .eq('session_id', id),
                withIntegrationRequest(actors.outsider, journal.ownerTag, () =>
                  loadSessionDetailView(id),
                ),
              ]);
              expect(session.error).toBeNull();
              const isReadable = session.data?.length === 1;
              expect(detail.success).toBe(isReadable);
              if (!isReadable) expect(participants.data).toEqual([]);
              if (isReadable) names.push(name);
            }
            return names.sort();
          };

          /** フォロワーとして申請し、申請中になったことを確かめる。 */
          const apply = async (name: string) => {
            const appliedId = search.sessionIdByName.get(name);
            if (isNil(appliedId))
              throw new Error('申請するセッションを作っていません。');
            const application = {
              kind: 'session_participants',
              sessionId: appliedId,
              userId: identity.appUserId,
            } as const;
            await journal.reserve(application);
            const applied = await withIntegrationRequest(
              actors.outsider,
              journal.ownerTag,
              () =>
                applyToSessionAction(appliedId, {
                  participantType: 'PLAYER',
                  applicationMessage: '',
                }),
            );
            expect(applied).toEqual({ success: true, data: undefined });
            await journal.record(application);
            const rows = await actors['creator-only'].client
              .from('session_participants')
              .select('participant_status')
              .eq('session_id', appliedId)
              .eq('user_id', identity.appUserId);
            expect(rows.data).toEqual([{ participant_status: 'PENDING' }]);
          };

          expect(await readable()).toEqual([]);

          // GM がいれば、作成者のフォロワーには見せない
          await setFollow('creator-only', true);
          expect(await readable()).toEqual([
            'GMが未定の限定',
            'GMが未定の限定に申請',
          ]);
          await apply('GMが未定の限定に申請');
          // 申請中の人は関係者なので、フォローをやめても申請したセッションは読める
          await setFollow('creator-only', false);
          expect(await readable()).toEqual(['GMが未定の限定に申請']);

          await setFollow('keeper-only', true);
          expect(await readable()).toEqual([
            'GMがいる限定',
            'GMがいる限定に申請',
            'GMが未定の限定に申請',
          ]);
          await apply('GMがいる限定に申請');
          await setFollow('keeper-only', false);
          expect(await readable()).toEqual([
            'GMがいる限定に申請',
            'GMが未定の限定に申請',
          ]);
          completeIntegrationCheck(evidence, DETAIL, 'authorization');
        },
      );
    },
  );

  test(
    'フォロワーのみのセッションの一括拒否・GM の交代・参加者から外された通知は、今も見られるフォロワーなら詳細に移れ、フォローをやめると移れない',
    {
      meta: {
        ledger: {
          caseId: 'session-access-follower-notice',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'outsider',
        [
          {
            session_name: '限定',
            participants: [KEEPER, participant('outsider')],
            ...FOLLOWERS_ONLY,
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, as } = sessionReader(fixture, '限定');
          const keeperId = fixture.actors['keeper-only'].identity.appUserId;
          await as('outsider', () => setFollowAction(keeperId, true));
          const hrefs = await hrefsAfterRemoval(fixture, '限定');

          expect(await hrefs()).toEqual(
            Array(3).fill(`/sessions/${sessionId}`),
          );

          await as('outsider', () => setFollowAction(keeperId, false));
          expect(await hrefs()).toEqual([null, null, null]);
          completeIntegrationCheck(evidence, DETAIL, 'authorization');
        },
      );
    },
  );

  test(
    'URL を知っている人だけのセッションの一括拒否・GM の交代・参加者から外された通知は、外れたあとも詳細に移れる',
    {
      meta: {
        ledger: {
          caseId: 'session-access-link-only-notice',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'outsider',
        [
          {
            session_name: 'URL限定',
            participants: [KEEPER, participant('outsider')],
            ...LINK_ONLY,
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, as } = sessionReader(fixture, 'URL限定');
          const hrefs = await hrefsAfterRemoval(fixture, 'URL限定');
          expect(await hrefs()).toEqual(
            Array(3).fill(`/sessions/${sessionId}`),
          );
          const detail = await as('outsider', () =>
            loadSessionDetailView(sessionId),
          );
          expect(detail.success).toBe(true);

          // 完了すると詳細を開けなくなるので、移る先も無くなる
          const { error } = await createIntegrationAdminClient()
            .from('game_sessions')
            .update({ session_phase: 'COMPLETED' })
            .eq('game_session_id', sessionId);
          expect(error).toBeNull();
          expect(await hrefs()).toEqual([null, null, null]);
          completeIntegrationCheck(evidence, DETAIL, 'authorization');
        },
      );
    },
  );

  for (const variant of ['anonymous', 'outsider'] as const)
    test(
      `関係者でもフォロワーでもない人がフォロワーのみの詳細を開くと、存在しない ID と同じ「見つからない」になる（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-access-not-found',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        const ended = {
          session_phase: 'COMPLETED',
          participants: [KEEPER, PLAYER],
          ...confirmedOn('2026-01-10', '20:00', '23:00'),
        } as const;
        await withSessions(
          context,
          variant,
          [
            { session_name: '公開', ...ended },
            { session_name: '限定', ...ended, ...FOLLOWERS_ONLY },
          ],
          async ({ actors, search, journal }, evidence) => {
            const publicId = search.sessionIdByName.get('公開');
            const limitedId = search.sessionIdByName.get('限定');
            if (isNil(publicId) || isNil(limitedId))
              throw new Error('開くセッションを作っていません。');
            for (const { target, isRouteOnly, load } of PAGES) {
              const { default: Page } = await load();
              const open = (sessionId: string) =>
                withIntegrationRequest(
                  actors[variant],
                  journal.ownerTag,
                  async () => {
                    const page = await Page({
                      params: Promise.resolve({ id: sessionId }),
                    });
                    return isRouteOnly ? page.type(page.props) : page;
                  },
                );
              // 同じ人でも、全体公開なら開ける。
              await expect(open(publicId)).resolves.toMatchObject({
                props: expect.any(Object),
              });
              // Next が「見つからない」の画面を出すときに投げる印。
              const missing = { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' };
              await expect(open(ulid())).rejects.toMatchObject(missing);
              await expect(open(limitedId)).rejects.toMatchObject(missing);
              completeIntegrationCheck(evidence, target, 'authorization');
            }
          },
        );
      },
    );

  for (const variant of ['anonymous', 'outsider'] as const) {
    /** 参加者とリンクの付いた、URL を知っている人だけのセッション2件と、比べるための全体公開 */
    const linkOnlySessions = [
      { session_name: '公開', visibility: 'PUBLIC' as const },
      { session_name: 'URL限定', ...LINK_ONLY },
      { session_name: '別のURL限定', ...LINK_ONLY },
    ].map((session) => ({
      ...session,
      participants: [KEEPER, PLAYER],
      links: [session.session_name],
    }));

    test(
      `ID を指定しない読み出しには、URL を知っている人だけのセッション・参加者・リンクが1件も返らない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-access-link-only-enumerate',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          linkOnlySessions,
          async ({ actors, search }, evidence) => {
            const { client } = actors[variant];
            const publicId = search.sessionIdByName.get('公開');
            const ids = [...search.sessionIdByName.values()];

            const sessions = await client
              .from('game_sessions')
              .select('game_session_id')
              .in('game_session_id', ids);
            expect(sessions).toMatchObject({
              error: null,
              data: [{ game_session_id: publicId }],
            });
            const byVisibility = await client
              .from('game_sessions')
              .select('game_session_id')
              .eq('visibility', 'LINK_ONLY');
            expect(byVisibility).toMatchObject({ error: null, data: [] });

            const participants = await client
              .from('session_participants')
              .select('session_id')
              .in('session_id', ids);
            expect(participants.error).toBeNull();
            expect(
              new Set(participants.data?.map((row) => row.session_id)),
            ).toEqual(new Set([publicId]));

            const links = await client
              .from('session_links')
              .select('session_id')
              .in('session_id', ids);
            // リンクは、公開範囲によらず主催者と参加が確定した人だけが読める
            expect(links).toMatchObject({ error: null, data: [] });
            completeIntegrationCheck(evidence, DETAIL, 'authorization');
          },
        );
      },
    );

    test(
      `ID を指定すれば、URL を知っている人だけのセッションをその1件だけ読める（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-access-link-only-open',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [
            ...linkOnlySessions,
            ...(['PREPARATION', 'IN_PROGRESS', 'CANCELLED'] as const).map(
              (session_phase) => ({
                session_name: session_phase,
                session_phase,
                participants: [KEEPER, PLAYER],
                links: [session_phase],
                ...LINK_ONLY,
              }),
            ),
          ],
          async ({ actors, search, journal }, evidence) => {
            const actor = actors[variant];
            const publicId = search.sessionIdByName.get('公開');
            for (const name of [
              'URL限定',
              'PREPARATION',
              'IN_PROGRESS',
              'CANCELLED',
            ]) {
              const sessionId = search.sessionIdByName.get(name);
              if (isNil(publicId) || isNil(sessionId))
                throw new Error('開くセッションを作っていません。');

              // 条件を付けずに読んでも、指定した1件のほかは返らない
              const sessions = await actor.client
                .from('game_sessions')
                .select('game_session_id')
                .eq('visibility', 'LINK_ONLY')
                .setHeader(SESSION_ID_HEADER, sessionId);
              expect(sessions, name).toMatchObject({
                error: null,
                data: [{ game_session_id: sessionId }],
              });
              const participants = await actor.client
                .from('session_participants')
                .select('session_id')
                .in('session_id', [...search.sessionIdByName.values()])
                .setHeader(SESSION_ID_HEADER, sessionId);
              expect(participants.error).toBeNull();
              expect(
                new Set(participants.data?.map((row) => row.session_id)),
              ).toEqual(new Set([publicId, sessionId]));

              const detail = await withIntegrationRequest(
                actor,
                journal.ownerTag,
                () => loadSessionDetailView(sessionId),
              );
              if (!detail.success) throw detail.error;
              expect(detail.data.session.sessionName).toBe(name);
              expect(detail.data.session.participants).toHaveLength(2);
              expect(detail.data.session.links).toEqual([]);
            }
            completeIntegrationCheck(evidence, DETAIL, 'authorization');
          },
        );
      },
    );

    test(
      `完了した、URL を知っている人だけのセッションは、ID を指定しても読めない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-access-link-only-completed',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        const ended = {
          session_phase: 'COMPLETED',
          participants: [KEEPER, PLAYER],
          ...confirmedOn('2026-01-10', '20:00', '23:00'),
        } as const;
        await withSessions(
          context,
          variant,
          [
            { session_name: '公開', ...ended },
            { session_name: 'URL限定', ...ended, ...LINK_ONLY },
          ],
          async ({ actors, search }, evidence) => {
            const readWithId = async (name: string) => {
              const sessionId = search.sessionIdByName.get(name) ?? '';
              const { client } = actors[variant];
              const session = await client
                .from('game_sessions')
                .select('session_name')
                .eq('game_session_id', sessionId)
                .setHeader(SESSION_ID_HEADER, sessionId);
              const participants = await client
                .from('session_participants')
                .select('user_id')
                .eq('session_id', sessionId)
                .setHeader(SESSION_ID_HEADER, sessionId);
              expect([session.error, participants.error]).toEqual([null, null]);
              return [session.data?.length, participants.data?.length];
            };
            // 同じ人でも、全体公開なら完了したあとも読める。
            expect(await readWithId('公開')).toEqual([1, 2]);
            expect(await readWithId('URL限定')).toEqual([0, 0]);
            completeIntegrationCheck(evidence, DETAIL, 'authorization');
          },
        );
      },
    );
  }

  test(
    'ログイン済みの利用者は、URL を知っている人だけのセッションに申請でき、辞退したあとも申請し直せる',
    {
      meta: {
        ledger: {
          caseId: 'session-access-link-only-apply',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'outsider',
        [
          { session_name: 'はじめて', participants: [KEEPER], ...LINK_ONLY },
          {
            session_name: '辞退したあと',
            participants: [
              KEEPER,
              participant('outsider', 'PLAYER', 'WITHDRAWN'),
            ],
            ...LINK_ONLY,
          },
        ],
        async ({ actors, search, journal }, evidence) => {
          const { outsider } = actors;
          for (const [name, sessionId] of search.sessionIdByName) {
            const application = {
              kind: 'session_participants',
              sessionId,
              userId: outsider.identity.appUserId,
            } as const;
            if (name === 'はじめて') await journal.reserve(application);
            const applied = await withIntegrationRequest(
              outsider,
              journal.ownerTag,
              () =>
                applyToSessionAction(sessionId, {
                  participantType: 'PLAYER',
                  applicationMessage: '',
                }),
            );
            expect(applied).toEqual({ success: true, data: undefined });
            if (name === 'はじめて') await journal.record(application);
            const rows = await actors['creator-only'].client
              .from('session_participants')
              .select('participant_status')
              .eq('session_id', sessionId)
              .eq('user_id', outsider.identity.appUserId);
            expect(rows.data).toEqual([{ participant_status: 'PENDING' }]);
          }
          completeIntegrationCheck(evidence, DETAIL, 'authorization');
        },
      );
    },
  );

  test(
    'URL を知っている人だけのセッションのページは、検索エンジンに載せないよう指定する',
    {
      meta: {
        ledger: {
          caseId: 'session-access-link-only-noindex',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'anonymous',
        [
          { session_name: '公開', participants: [KEEPER] },
          { session_name: 'URL限定', participants: [KEEPER], ...LINK_ONLY },
        ],
        async ({ actors, search, journal }, evidence) => {
          for (const { target, load } of PAGES) {
            const { generateMetadata } = await load();
            const robots: unknown[] = [];
            for (const id of search.sessionIdByName.values()) {
              const metadata = await withIntegrationRequest(
                actors.anonymous,
                journal.ownerTag,
                () => generateMetadata({ params: Promise.resolve({ id }) }),
              );
              expect(metadata.title).toEqual(expect.any(String));
              robots.push(metadata.robots);
            }
            expect(robots).toEqual([undefined, { index: false }]);
            completeIntegrationCheck(evidence, target, 'response');
          }
        },
      );
    },
  );

  test(
    '「フォロー中の主催者」での検索と主催者のページには、フォローしている人が主催する全体公開とフォロワーのみの募集が並ぶ',
    {
      meta: {
        ledger: {
          caseId: 'session-search-following',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'outsider',
        [
          { session_name: 'GMの公開', participants: [KEEPER] },
          {
            session_name: 'GMのシナリオ未定',
            participants: [KEEPER],
            scenario_id: null,
          },
          {
            session_name: 'GMの限定',
            participants: [KEEPER],
            ...FOLLOWERS_ONLY,
          },
          { session_name: '作成者の公開', participants: [] },
          {
            session_name: '作成者の限定',
            participants: [],
            ...FOLLOWERS_ONLY,
          },
        ],
        async (fixture, evidence) => {
          const { actors, journal } = fixture;
          const keeperId = actors['keeper-only'].identity.appUserId;
          const searchFollowing = (actor: 'outsider' | 'anonymous') =>
            requestAs(
              fixture,
              actor,
              searchSessions,
              buildPublicListUrl('following=true', 0),
            );
          const found = async () => {
            const response = await searchFollowing('outsider');
            expect(response.status).toBe(200);
            const { sessions, totalCount }: SearchResult<PublicSession> =
              await response.json();
            expect(totalCount).toBe(sessions.length);
            return sessions
              .map(({ sessionName, visibility }) => [sessionName, visibility])
              .sort();
          };
          const hostedFor = async (actor: 'outsider' | 'anonymous') => {
            const view = await withIntegrationRequest(
              actors[actor],
              journal.ownerTag,
              () => getUserViewModel(`@${fixtureUserName(keeperId)}`),
            );
            if (!view.success) throw view.error;
            return view.data?.hostedRecruitments
              .map(({ sessionName, visibility }) => [sessionName, visibility])
              .sort();
          };
          const openToAll = [
            ['GMのシナリオ未定', 'PUBLIC'],
            ['GMの公開', 'PUBLIC'],
          ];
          const both = [...openToAll, ['GMの限定', 'FOLLOWERS_ONLY']];

          expect(await found()).toEqual([]);
          expect(await hostedFor('outsider')).toEqual(openToAll);
          await withIntegrationRequest(actors.outsider, journal.ownerTag, () =>
            setFollowAction(keeperId, true),
          );
          expect(await found()).toEqual(both);
          expect(await hostedFor('outsider')).toEqual(both);
          expect(await hostedFor('anonymous')).toEqual(openToAll);
          expect((await searchFollowing('anonymous')).status).toBe(401);
          completeIntegrationCheck(evidence, SEARCH, 'authorization');
        },
      );
    },
  );

  for (const variant of [
    'creator-only',
    'keeper-only',
    'confirmed-player',
  ] as const)
    test(
      `公開の検索には、関係者にも全体公開のセッションだけが出る（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-access-search',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        const participants = [KEEPER, PLAYER];
        await withSessions(
          context,
          variant,
          [
            { session_name: '検索する公開', participants },
            { session_name: '検索する限定', participants, ...FOLLOWERS_ONLY },
            { session_name: '検索するURL限定', participants, ...LINK_ONLY },
          ],
          async (fixture, evidence) => {
            const response = await requestAs(
              fixture,
              variant,
              searchSessions,
              buildPublicListUrl(
                new URLSearchParams({ q: '検索する' }).toString(),
                0,
              ),
            );
            expect(response.status).toBe(200);
            const { sessions, totalCount }: SearchResult<PublicSession> =
              await response.json();
            expect(sessions.map(({ sessionName }) => sessionName)).toEqual([
              '検索する公開',
            ]);
            expect(totalCount).toBe(1);
            completeIntegrationCheck(evidence, SEARCH, 'authorization');
          },
        );
      },
    );
});
