import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import { buildPublicListUrl } from '../listQueries';
import { withdrawFromSession } from '../participantAdapter';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import {
  confirmedOn,
  KEEPER,
  PLAYER,
  participant,
  requestAs,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';
import { SessionNotFoundError } from '@/app/(main)/sessions/[id]/adapter';
import { loadSessionDetailView } from '@/app/(main)/sessions/[id]/viewModel';
import { GET as searchSessions } from '@/app/api/sessions/search/route';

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

  for (const variant of ['anonymous', 'outsider'] as const)
    test(
      `関係者でない人がフォロワーのみの詳細を開くと、存在しない ID と同じ「見つからない」になる（${variant}）`,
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
