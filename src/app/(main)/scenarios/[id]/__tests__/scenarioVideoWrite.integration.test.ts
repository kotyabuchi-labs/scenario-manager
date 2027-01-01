import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import { createVideoAction, deleteVideoAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withScenarioSearchIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import {
  KEEPER,
  openDetail,
  scenarioIdOf,
} from '@/__tests__/helpers/scenarioDetailIntegration';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { ScenarioSeed } from '../../../../../../e2e/fixtures/scenarioSearch';

const ACTIONS = 'action:src/app/(main)/scenarios/[id]/actions.ts';
const CREATE = `${ACTIONS}#createVideoAction`;
const DELETE = `${ACTIONS}#deleteVideoAction`;

const LOGIN_REQUIRED = {
  success: false,
  error: { reason: 'unauthenticated', message: 'ログインが必要です' },
};
const SAVED = { success: true, data: undefined };
const SAVE_FAILED = {
  success: false,
  error: {
    message: '動画を登録できませんでした',
  },
};
const DUPLICATED = {
  success: false,
  error: { message: 'この動画は既に登録されています', field: 'videoUrl' },
};
const DELETE_FAILED = {
  success: false,
  error: { message: '動画を削除できませんでした' },
};

/** 権限が無いときと、CHECK・UNIQUE に反するときに、Postgres が返すコード */
const INSUFFICIENT_PRIVILEGE = '42501';
const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';

const PLAYER = {
  user: 'confirmed-player',
  type: 'PLAYER',
  status: 'CONFIRMED',
} as const;
const COMPLETED = { session_phase: 'COMPLETED' } as const;

/** 確定した参加者から見た関わり方の違うセッションを、2つのシナリオに置いた状態。 */
const SEEDS: ScenarioSeed[] = [
  {
    name: '遊んだシナリオ',
    sessions: [
      {
        ...COMPLETED,
        session_name: '日程の無い卓',
        participants: [KEEPER, PLAYER],
      },
      {
        ...COMPLETED,
        session_name: 'PLで遊んだ卓',
        schedule_date: '2026-05-19T12:00:00Z',
        participants: [KEEPER, PLAYER],
        videos: [
          { user: 'confirmed-player', title: '自分の動画' },
          { user: 'keeper-only', title: 'GMの動画' },
        ],
      },
      {
        ...COMPLETED,
        session_name: '観戦した卓',
        schedule_date: '2026-10-19T12:00:00Z',
        participants: [KEEPER, { ...PLAYER, type: 'SPECTATOR' }],
      },
      {
        ...COMPLETED,
        session_name: '申請のままの卓',
        schedule_date: '2026-09-19T12:00:00Z',
        participants: [KEEPER, { ...PLAYER, status: 'PENDING' }],
      },
      {
        ...COMPLETED,
        session_name: '参加していない卓',
        schedule_date: '2026-08-19T12:00:00Z',
        participants: [KEEPER],
      },
      {
        session_name: '進行中の卓',
        session_phase: 'IN_PROGRESS',
        schedule_date: '2026-07-19T12:00:00Z',
        participants: [KEEPER, PLAYER],
      },
    ],
  },
  {
    name: 'ほかのシナリオ',
    sessions: [
      {
        ...COMPLETED,
        session_name: 'ほかのシナリオの卓',
        participants: [KEEPER, PLAYER],
      },
    ],
  },
];

/** SEEDS に、GM・PL・観戦者がそろったセッションを足した状態。 */
const NOTIFY_SEEDS = SEEDS.map((seed, index) =>
  index === 0
    ? {
        ...seed,
        sessions: [
          ...(seed.sessions ?? []),
          {
            ...COMPLETED,
            session_name: '全員そろった卓',
            participants: [
              KEEPER,
              PLAYER,
              { user: 'outsider', type: 'SPECTATOR', status: 'CONFIRMED' },
            ],
          },
        ],
      }
    : seed,
) satisfies ScenarioSeed[];

type ActorKind = keyof ScenarioSearchIntegrationFixture['actors'];

/** ULID の末尾の11文字は、YouTube の動画の ID と同じ文字だけでできた乱数 */
const createVideoId = () => ulid().slice(-11);
const watchUrl = (videoId: string) =>
  `https://www.youtube.com/watch?v=${videoId}`;

/** ほかの利用者の行が変わっていないことまで見るため、RLS を通さず全行を読む。 */
const readVideos = async (scenarioId: string) => {
  const { data } = await createIntegrationAdminClient()
    .from('video_links')
    .select('*')
    .eq('scenario_id', scenarioId)
    .order('video_link_id');
  if (isNil(data)) throw new Error('動画を読み取れませんでした');
  return data;
};

const openSeeds = async (fixture: ScenarioSearchIntegrationFixture) => {
  const { actors, journal, search } = fixture;
  const scenarioId = scenarioIdOf(fixture, '遊んだシナリオ');
  const run = <T>(kind: ActorKind, action: () => Promise<T>) =>
    withIntegrationRequest(actors[kind], journal.ownerTag, action);
  const sessionIdOf = (name: string) => {
    const sessionId = search.sessionIdByName.get(name);
    if (isNil(sessionId)) throw new Error(`${name}がありません`);
    return sessionId;
  };
  const videos = await readVideos(scenarioId);
  const videoOf = (title: string) => {
    const video = videos.find((row) => row.title === title);
    if (isNil(video)) throw new Error(`${title}がありません`);
    return video;
  };
  return {
    scenarioId,
    sessionIdOf,
    ownVideo: videoOf('自分の動画'),
    keeperVideo: videoOf('GMの動画'),
    userIdOf: (kind: Exclude<ActorKind, 'anonymous'>) =>
      actors[kind].identity.appUserId,
    run,
    /** 動画を登録し、できた行を fixture の cleanup で消せるよう記録する。 */
    register: async (
      kind: Exclude<ActorKind, 'anonymous'>,
      sessionName: string,
      input: { videoUrl: string; title?: string; spoiler?: boolean },
    ) => {
      const sessionId = sessionIdOf(sessionName);
      const resource = {
        kind: 'video_links',
        id: ulid(),
        scenarioId,
        sessionId,
        createdBy: actors[kind].identity.appUserId,
      } as const;
      await journal.reserve(resource);
      const result = await run(kind, () =>
        createVideoAction(
          { scenarioId, videoLinkId: resource.id },
          { title: '新しい動画', spoiler: false, ...input, sessionId },
        ),
      );
      if (result.success) await journal.record(resource);
      return { result, videoLinkId: resource.id };
    },
  };
};

describe.sequential('プレイ動画を登録・削除する Action と DB の結果', () => {
  test(
    '完了したセッションの主催者・GM・PL・観戦者が登録でき、開き直しても一覧に出る',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-register',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SEEDS,
        async (fixture, evidence) => {
          const { scenarioId, sessionIdOf, userIdOf, register } =
            await openSeeds(fixture);
          for (const [kind, sessionName] of [
            ['creator-only', '参加していない卓'],
            ['keeper-only', '参加していない卓'],
            ['confirmed-player', 'PLで遊んだ卓'],
            ['confirmed-player', '観戦した卓'],
          ] as const) {
            const videoId = createVideoId();
            const { result, videoLinkId } = await register(kind, sessionName, {
              videoUrl: `https://youtu.be/${videoId}?t=10`,
              title: ' 振り返り雑談 ',
              spoiler: true,
            });
            expect(result, `${kind} ${sessionName}`).toEqual(SAVED);
            expect(await readVideos(scenarioId)).toContainEqual(
              expect.objectContaining({
                video_link_id: videoLinkId,
                session_id: sessionIdOf(sessionName),
                created_by_id: userIdOf(kind),
                video_url: watchUrl(videoId),
                title: '振り返り雑談',
                spoiler: true,
              }),
            );
            const { videos } = await openDetail(
              fixture,
              kind,
              '遊んだシナリオ',
            );
            expect(videos?.[0]).toMatchObject({
              videoLinkId,
              title: '振り返り雑談',
              spoiler: true,
              createdById: userIdOf(kind),
            });
          }
          expect(revalidatePath).toHaveBeenCalledWith(
            `/scenarios/${scenarioId}`,
          );
          completeIntegrationCheck(evidence, CREATE, 'persist');
        },
      );
    },
  );

  test(
    '登録すると、主催者・GM・確定した PL と観戦者のうち、登録した本人を除くそれぞれに1件ずつ通知が届く',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-notify',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        NOTIFY_SEEDS,
        async (fixture, evidence) => {
          const { sessionIdOf, userIdOf, register } = await openSeeds(fixture);
          const readNotices = async (session: string) => {
            const { data } = await createIntegrationAdminClient()
              .from('notifications')
              .select('recipient_id, actor_id')
              .eq('type', 'VIDEO_REGISTERED')
              .eq('session_id', sessionIdOf(session))
              .order('recipient_id');
            return data;
          };
          const notices = (
            actor: 'confirmed-player' | 'creator-only',
            ...recipients: Parameters<typeof userIdOf>[0][]
          ) =>
            recipients
              .map(userIdOf)
              .toSorted()
              .map((recipient) => ({
                recipient_id: recipient,
                actor_id: userIdOf(actor),
              }));

          const videoUrl = watchUrl(createVideoId());
          const { result } = await register(
            'confirmed-player',
            '全員そろった卓',
            { videoUrl },
          );
          expect(result).toEqual(SAVED);
          const byPlayer = notices(
            'confirmed-player',
            'creator-only',
            'keeper-only',
            'outsider',
          );
          expect(await readNotices('全員そろった卓')).toEqual(byPlayer);

          // 登録できなければ、通知も作らない。
          const refused = await register('creator-only', '全員そろった卓', {
            videoUrl,
          });
          expect(refused.result).toEqual(DUPLICATED);
          expect(await readNotices('全員そろった卓')).toEqual(byPlayer);

          // 申請中の人（confirmed-player）には届かない。
          const pending = await register('creator-only', '申請のままの卓', {
            videoUrl: watchUrl(createVideoId()),
          });
          expect(pending.result).toEqual(SAVED);
          expect(await readNotices('申請のままの卓')).toEqual(
            notices('creator-only', 'keeper-only'),
          );
          completeIntegrationCheck(evidence, CREATE, 'persist');
        },
      );
    },
  );

  test(
    '登録できるセッションは、関係者である、このシナリオの完了したセッションだけを、開催日の新しい順に返す',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-session-choices',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SEEDS,
        async (fixture, evidence) => {
          const all = [
            '観戦した卓',
            '申請のままの卓',
            '参加していない卓',
            'PLで遊んだ卓',
            '日程の無い卓',
          ];
          for (const [kind, expected] of [
            [
              'confirmed-player',
              ['観戦した卓', 'PLで遊んだ卓', '日程の無い卓'],
            ],
            ['creator-only', all],
            ['keeper-only', all],
            ['outsider', []],
            ['anonymous', []],
          ] as const) {
            const { registrableSessions } = await openDetail(
              fixture,
              kind,
              '遊んだシナリオ',
            );
            expect(
              registrableSessions.map(({ sessionName }) => sessionName),
              kind,
            ).toEqual(expected);
          }
          completeIntegrationCheck(evidence, CREATE, 'authorization');
        },
      );
    },
  );

  test(
    '関係者でないセッション・完了していないセッション・シナリオの違うセッション・ほかの人の名前では、直接呼んでも登録できない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-register-refused',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SEEDS,
        async (fixture, evidence) => {
          const { scenarioId, sessionIdOf, userIdOf, register } =
            await openSeeds(fixture);
          const before = await readVideos(scenarioId);
          const insert = async (
            kind: 'confirmed-player' | 'outsider',
            values: { session_id: string; created_by_id?: string },
          ) => {
            const { error } = await fixture.actors[kind].client
              .from('video_links')
              .insert({
                video_link_id: ulid(),
                scenario_id: scenarioId,
                created_by_id: userIdOf(kind),
                video_url: watchUrl(createVideoId()),
                title: '直接の登録',
                ...values,
              });
            return error?.code;
          };
          for (const [kind, sessionName] of [
            ['confirmed-player', '申請のままの卓'],
            ['confirmed-player', '参加していない卓'],
            ['confirmed-player', '進行中の卓'],
            ['confirmed-player', 'ほかのシナリオの卓'],
            ['outsider', 'PLで遊んだ卓'],
          ] as const) {
            const { result } = await register(kind, sessionName, {
              videoUrl: watchUrl(createVideoId()),
            });
            expect(result, sessionName).toEqual(SAVE_FAILED);
            expect(
              await insert(kind, { session_id: sessionIdOf(sessionName) }),
              sessionName,
            ).toBe(INSUFFICIENT_PRIVILEGE);
          }
          expect(
            await insert('confirmed-player', {
              session_id: sessionIdOf('PLで遊んだ卓'),
              created_by_id: userIdOf('keeper-only'),
            }),
          ).toBe(INSUFFICIENT_PRIVILEGE);
          expect(await readVideos(scenarioId)).toEqual(before);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, CREATE, 'rls');
        },
      );
    },
  );

  test(
    '同じ動画・対応していない URL・長さの合わないタイトルは、Action も DB も受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-register-validation',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SEEDS,
        async (fixture, evidence) => {
          const {
            scenarioId,
            sessionIdOf,
            userIdOf,
            ownVideo,
            keeperVideo,
            run,
            register,
          } = await openSeeds(fixture);
          const longest = await register('confirmed-player', 'PLで遊んだ卓', {
            videoUrl: watchUrl(createVideoId()),
            title: 'あ'.repeat(100),
          });
          expect(longest.result).toEqual(SAVED);
          const before = await readVideos(scenarioId);

          const takenId = keeperVideo.video_url.slice(-11);
          for (const videoUrl of [
            keeperVideo.video_url,
            `https://youtu.be/${takenId}?si=share`,
            `https://m.youtube.com/watch?app=desktop&v=${takenId}&t=30`,
            `https://www.youtube.com/shorts/${takenId}`,
          ]) {
            const { result } = await register(
              'confirmed-player',
              '観戦した卓',
              { videoUrl },
            );
            expect(result, videoUrl).toEqual(DUPLICATED);
          }

          const reject = (message: string) => ({
            success: false,
            error: { message },
          });
          const newUrl = watchUrl(createVideoId());
          for (const [input, message] of [
            ...[
              'https://www.twitch.tv/videos/2049381',
              'https://www.youtube.com/@channel',
              'https://youtube.com.example.com/watch?v=jNQXAC9IVRw',
              '',
            ].map(
              (videoUrl) =>
                [
                  { videoUrl },
                  'YouTube かニコニコ動画の、動画の URL を入力してください',
                ] as const,
            ),
            [{ videoUrl: newUrl, title: ' 　' }, 'タイトルを入力してください'],
            [
              { videoUrl: newUrl, title: 'あ'.repeat(101) },
              'タイトルは100文字以内で入力してください',
            ],
          ] as const) {
            const { result } = await register(
              'confirmed-player',
              'PLで遊んだ卓',
              input,
            );
            expect(result, JSON.stringify(input)).toEqual(reject(message));
          }
          // 画面で採番する ID の形も確かめる
          expect(
            await run('confirmed-player', () =>
              createVideoAction(
                { scenarioId, videoLinkId: 'video-1' },
                {
                  videoUrl: newUrl,
                  title: '新しい動画',
                  sessionId: sessionIdOf('PLで遊んだ卓'),
                  spoiler: false,
                },
              ),
            ),
          ).toEqual(SAVE_FAILED);

          const rejectedValues: [
            { video_url?: string; title?: string },
            string,
          ][] = [
            [{ video_url: ownVideo.video_url }, UNIQUE_VIOLATION],
            [
              { video_url: `https://youtu.be/${createVideoId()}` },
              CHECK_VIOLATION,
            ],
            [{ video_url: `${newUrl}&t=10` }, CHECK_VIOLATION],
            [{ video_url: 'https://www.twitch.tv/videos/1' }, CHECK_VIOLATION],
            [{ title: ' ' }, CHECK_VIOLATION],
            [{ title: 'あ'.repeat(101) }, CHECK_VIOLATION],
          ];
          for (const writer of [
            fixture.actors['confirmed-player'].client,
            createIntegrationAdminClient(),
          ])
            for (const [values, code] of rejectedValues) {
              const { error } = await writer.from('video_links').insert({
                video_link_id: ulid(),
                scenario_id: scenarioId,
                session_id: sessionIdOf('PLで遊んだ卓'),
                created_by_id: userIdOf('confirmed-player'),
                video_url: newUrl,
                title: '直接の登録',
                ...values,
              });
              expect(error?.code, JSON.stringify(values)).toBe(code);
            }
          expect(await readVideos(scenarioId)).toEqual(before);
          completeIntegrationCheck(evidence, CREATE, 'validation');
        },
      );
    },
  );

  test(
    '自分が登録した動画の削除を保存し、ほかの動画は変えない。削除した動画は登録し直せる',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-delete',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SEEDS,
        async (fixture, evidence) => {
          const { scenarioId, ownVideo, keeperVideo, run, register } =
            await openSeeds(fixture);
          const remove = () =>
            run('confirmed-player', () =>
              deleteVideoAction(
                { scenarioId, videoLinkId: ownVideo.video_link_id },
                false,
              ),
            );
          expect(await remove()).toEqual(SAVED);
          expect(await readVideos(scenarioId)).toEqual([keeperVideo]);
          expect(revalidatePath).toHaveBeenCalledWith(
            `/scenarios/${scenarioId}`,
          );
          const { videos } = await openDetail(
            fixture,
            'confirmed-player',
            '遊んだシナリオ',
          );
          expect(videos?.map(({ title }) => title)).toEqual(['GMの動画']);

          // もう無い動画は削除できない。
          expect(await remove()).toEqual(DELETE_FAILED);
          const { result } = await register(
            'confirmed-player',
            'PLで遊んだ卓',
            { videoUrl: ownVideo.video_url },
          );
          expect(result).toEqual(SAVED);
          completeIntegrationCheck(evidence, DELETE, 'persist');
          completeIntegrationCheck(evidence, DELETE, 'authorization');
        },
      );
    },
  );

  test(
    '同じ ID の登録を送り直しても1件のままで成功し、ほかの人の行の ID では、その行を変えない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-resend',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SEEDS,
        async (fixture, evidence) => {
          const { scenarioId, sessionIdOf, keeperVideo, run, register } =
            await openSeeds(fixture);
          const before = await readVideos(scenarioId);
          const input = {
            videoUrl: watchUrl(createVideoId()),
            title: '新しい動画',
            spoiler: false,
          };
          const send = (videoLinkId: string) =>
            run('confirmed-player', () =>
              createVideoAction(
                { scenarioId, videoLinkId },
                { ...input, sessionId: sessionIdOf('PLで遊んだ卓') },
              ),
            );
          expect(await send(keeperVideo.video_link_id)).toEqual({
            success: false,
            error: { message: '動画を登録できませんでした', isIdTaken: true },
          });
          expect(await readVideos(scenarioId)).toEqual(before);

          const { result, videoLinkId } = await register(
            'confirmed-player',
            'PLで遊んだ卓',
            input,
          );
          expect(result).toEqual(SAVED);
          const saved = await readVideos(scenarioId);
          expect(saved).toHaveLength(before.length + 1);
          expect(await send(videoLinkId)).toEqual(SAVED);
          expect(await readVideos(scenarioId)).toEqual(saved);

          // 削除の送り直しは、もう無くても成功になる。
          for (const isResend of [false, true]) {
            expect(
              await run('confirmed-player', () =>
                deleteVideoAction({ scenarioId, videoLinkId }, isResend),
              ),
            ).toEqual(SAVED);
          }
          expect(await readVideos(scenarioId)).toEqual(before);
          completeIntegrationCheck(evidence, CREATE, 'persist');
          completeIntegrationCheck(evidence, DELETE, 'persist');
        },
      );
    },
  );

  test(
    'ほかの人の動画は、セッションの主催者や GM でも、直接呼んでも削除できず、登録した本人も内容を書き換えられない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-delete-others',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        SEEDS,
        async (fixture, evidence) => {
          const { scenarioId, ownVideo, run } = await openSeeds(fixture);
          const before = await readVideos(scenarioId);
          const videoLinkId = ownVideo.video_link_id;
          for (const kind of [
            'keeper-only',
            'creator-only',
            'outsider',
          ] as const) {
            expect(
              await run(kind, () =>
                deleteVideoAction({ scenarioId, videoLinkId }, false),
              ),
              kind,
            ).toEqual(DELETE_FAILED);
            const direct = await fixture.actors[kind].client
              .from('video_links')
              .delete()
              .eq('video_link_id', videoLinkId)
              .select('video_link_id');
            expect(direct.data, kind).toEqual([]);
          }
          for (const kind of ['confirmed-player', 'keeper-only'] as const) {
            const { error } = await fixture.actors[kind].client
              .from('video_links')
              .update({ title: '書き換え' })
              .eq('video_link_id', videoLinkId);
            expect(error?.code, kind).toBe(INSUFFICIENT_PRIVILEGE);
          }
          expect(await readVideos(scenarioId)).toEqual(before);
          completeIntegrationCheck(evidence, DELETE, 'rls');
        },
      );
    },
  );

  test(
    '未ログインの登録と削除を拒否し、何も変えない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-write-guest',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        SEEDS,
        async (fixture, evidence) => {
          const { scenarioId, sessionIdOf, userIdOf, ownVideo, run } =
            await openSeeds(fixture);
          const before = await readVideos(scenarioId);
          const videoUrl = watchUrl(createVideoId());
          const sessionId = sessionIdOf('PLで遊んだ卓');
          expect(
            await run('anonymous', () =>
              createVideoAction(
                { scenarioId, videoLinkId: ulid() },
                { videoUrl, title: '新しい動画', sessionId, spoiler: false },
              ),
            ),
          ).toEqual(LOGIN_REQUIRED);
          expect(
            await run('anonymous', () =>
              deleteVideoAction(
                { scenarioId, videoLinkId: ownVideo.video_link_id },
                false,
              ),
            ),
          ).toEqual(LOGIN_REQUIRED);
          const { client } = fixture.actors.anonymous;
          const inserted = await client.from('video_links').insert({
            video_link_id: ulid(),
            scenario_id: scenarioId,
            session_id: sessionId,
            created_by_id: userIdOf('confirmed-player'),
            video_url: videoUrl,
            title: '直接の登録',
          });
          expect(inserted.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
          const deleted = await client
            .from('video_links')
            .delete()
            .eq('video_link_id', ownVideo.video_link_id);
          expect(deleted.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
          expect(await readVideos(scenarioId)).toEqual(before);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, CREATE, 'authorization');
          completeIntegrationCheck(evidence, DELETE, 'authorization');
        },
      );
    },
  );
});
