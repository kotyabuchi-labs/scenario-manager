import { times } from 'ramda';
import { ulid } from 'ulid';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { env, installFakeBotWorld } from '../../__tests__/fakeBotWorld';
import { log } from '../../__tests__/recordedLogger';
import { DAY_MS } from '../../notifications/constants';
import { reportUnusedFeedbackImages } from '../run';

import { randomUUID } from 'node:crypto';
import { createFakeImageBucket } from '@/__tests__/helpers/fakeImageBucket';
import { fromEpochMs, parseTimestamp } from '@/lib/dateTime';

/** この Worker に結んだバケット。テストごとに入れ替える */
const workerEnv = vi.hoisted((): { FEEDBACK_SCREENSHOTS?: R2Bucket } => ({}));
vi.mock('cloudflare:workers', () => ({ env: workerEnv }));
vi.mock('@/lib/logger', async () => {
  const { recordedLogger } = await import('../../__tests__/recordedLogger');
  return recordedLogger;
});
vi.mock('@supabase/postgrest-js', (importOriginal) => importOriginal());

const NOW = parseTimestamp('2027-01-10T19:05:00Z');

const screenshotKey = () =>
  `feedback-screenshots/1700000000000-${randomUUID()}.png`;
const elementKey = (feedbackId = ulid()) => `feedback-elements/${feedbackId}`;
const post = (row: {
  feedback_id?: string;
  screenshot_url?: string | null;
}) => ({ feedback_id: ulid(), screenshot_url: null, ...row });

/** images を、置いてから ageMs たった画像としてバケットに入れて動かす */
const run = async (
  images: string[],
  posts: ReturnType<typeof post>[],
  {
    ageMs = DAY_MS,
    dbFailsFrom = Number.POSITIVE_INFINITY,
    respond = () => null,
  }: {
    ageMs?: number;
    dbFailsFrom?: number;
    /** 投稿の問い合わせへの応答を置き換える */
    respond?: () => Response | null;
  } = {},
) => {
  const world = installFakeBotWorld({ tables: { feedbacks: posts } });
  let reads = 0;
  world.intercept(() => {
    reads += 1;
    return reads >= dbFailsFrom
      ? Response.json({ message: '取得できない' }, { status: 500 })
      : respond();
  });
  workerEnv.FEEDBACK_SCREENSHOTS = createFakeImageBucket(
    images.map((key) => ({
      key,
      uploaded: fromEpochMs(NOW.getTime() - ageMs),
    })),
  ).bucket;
  await reportUnusedFeedbackImages(env, NOW);
  return { world, logs: log.mock.calls.map(([text]) => String(text)) };
};

afterEach(() => {
  vi.unstubAllGlobals();
  log.mockClear();
});

describe('使われていないフィードバックの画像を数える', () => {
  it('どの投稿にも付いていない画像だけを、件数とキーで知らせる', async () => {
    const used = screenshotKey();
    const unused = screenshotKey();
    const usedElement = post({});
    const unusedElement = elementKey();
    const { logs } = await run(
      [used, unused, elementKey(usedElement.feedback_id), unusedElement],
      [post({ screenshot_url: used }), usedElement],
    );
    expect(logs).toEqual([
      `使われていないフィードバックの画像: 2件（調べた画像: 4件） ${unused} ${unusedElement}`,
    ]);
  });

  it('置いてから24時間たっていない画像は数えない', async () => {
    const { logs } = await run([screenshotKey(), elementKey()], [], {
      ageMs: DAY_MS - 1,
    });
    expect(logs).toEqual([expect.stringContaining('画像: 0件')]);
  });

  it('アプリが付ける形でないキーは、投稿に付いていなくても数えない', async () => {
    const { logs } = await run(
      [
        'feedback-screenshots/memo.txt',
        'feedback-elements/memo',
        'other/a.png',
      ],
      [],
    );
    expect(logs).toEqual([expect.stringContaining('画像: 0件')]);
  });

  it('2ページ目より後ろの画像も、投稿と突き合わせる', async () => {
    const keys = times(screenshotKey, 120);
    const [unused = '', ...used] = keys;
    const { logs } = await run(
      keys,
      used.map((screenshot_url) => post({ screenshot_url })),
    );
    expect(logs).toEqual([
      `使われていないフィードバックの画像: 1件（調べた画像: 120件） ${unused}`,
    ]);
  });

  it(
    '途中で投稿を読めなくなったら、それまでに見つけた分も数えず、原因をログに残す',
    { meta: { commonEvidence: ['bot-feedback-image-read-failure'] } },
    async () => {
      const { logs } = await run(times(screenshotKey, 120), [], {
        dbFailsFrom: 2,
      });
      expect(logs).toEqual([expect.stringContaining('取得できない')]);
    },
  );

  it.each([
    ['404 で本文が空', () => new Response('', { status: 404 })],
    ['404 で本文が空の配列', () => Response.json([], { status: 404 })],
    ['200 で本文が空', () => new Response('', { status: 200 })],
    ['200 で件数の無い空の配列', () => Response.json([])],
    [
      '件数より少ない行',
      () => Response.json([], { headers: { 'content-range': '*/1' } }),
    ],
  ])('投稿の問い合わせの応答が%sなら、付いている投稿が無いとはみなさない', async (_, respond) => {
    const { logs } = await run([screenshotKey(), elementKey()], [], {
      respond,
    });
    expect(logs).toEqual([
      expect.stringContaining('画像を確かめられませんでした'),
    ]);
  });

  it('画像の一覧を読めなければ、何も数えず、原因をログに残す', async () => {
    installFakeBotWorld({ tables: {} });
    const { bucket, breakDown } = createFakeImageBucket();
    breakDown();
    workerEnv.FEEDBACK_SCREENSHOTS = bucket;
    await reportUnusedFeedbackImages(env, NOW);
    expect(log).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('R2 の一覧に失敗しました'),
    );
  });

  it('外部への呼び出しの上限に収まるところで止め、残りがあることを知らせる', async () => {
    const { world, logs } = await run(times(screenshotKey, 2300), []);
    expect(world.calls).toHaveLength(45);
    expect(logs).toEqual([
      expect.stringContaining('2250件（調べた画像: 2250件）'),
      expect.stringContaining('1回ですべてを調べられませんでした'),
    ]);
  });
});
