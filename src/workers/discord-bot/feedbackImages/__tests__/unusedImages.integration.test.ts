import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import { log } from '../../__tests__/recordedLogger';
import { FeedbackImageCleaner } from '../../index';
import { DAY_MS, HOUR_MS } from '../../notifications/constants';

import { randomUUID } from 'node:crypto';
import {
  installDiscordBotNetwork,
  runBotAt,
} from '@/__tests__/helpers/discordBotNetwork';
import { createFakeImageBucket } from '@/__tests__/helpers/fakeImageBucket';
import { sendPostWithImages } from '@/__tests__/helpers/feedbackPosts';
import { storedObjects } from '@/__tests__/helpers/integrationBucket';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withNotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { fromEpochMs } from '@/lib/dateTime';

/** この Worker に結んだバケット。テストごとに入れ替える */
const workerEnv = vi.hoisted((): { FEEDBACK_SCREENSHOTS?: R2Bucket } => ({}));
vi.mock('cloudflare:workers', () => ({
  env: workerEnv,
  waitUntil: vi.fn(),
  exports: {},
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));
vi.mock('@/lib/logger', async () => {
  const { recordedLogger } = await import('../../__tests__/recordedLogger');
  return recordedLogger;
});

const CLEANER =
  'function:src/workers/discord-bot/index.ts#FeedbackImageCleaner/run';
const EXECUTION_CONTEXT = {
  waitUntil: () => {},
  passThroughOnException: () => {},
  props: {},
};

describe.sequential('使われていないフィードバックの画像を確かめる', () => {
  test(
    '投稿に付いた画像と24時間たっていない画像は数えず、どの投稿にも付いていない画像だけを数え、投稿を読めなければ1つも数えない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-image-unused',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          // アプリが実際に置いたキーと、DB に保存した値を突き合わせる
          const { imageKeys } = await sendPostWithImages(fixture);
          expect(storedObjects().map(({ key }) => key)).toEqual(
            imageKeys.toSorted(),
          );
          const unusedKeys = [
            `feedback-screenshots/1700000000000-${randomUUID()}.png`,
            `feedback-elements/${ulid()}`,
          ];
          const now = new Date();
          const network = installDiscordBotNetwork({
            guildOwnerDiscordId: '900000000000000011',
            now,
          });
          /** すべての画像を、置いてから ageMs たったものとして動かし、残したログを返す */
          const runCleaner = async (ageMs: number) => {
            const uploaded = fromEpochMs(now.getTime() - ageMs);
            workerEnv.FEEDBACK_SCREENSHOTS = createFakeImageBucket(
              [...imageKeys, ...unusedKeys].map((key) => ({ key, uploaded })),
            ).bucket;
            log.mockClear();
            await runBotAt(now, () =>
              new FeedbackImageCleaner(EXECUTION_CONTEXT, network.env).run(),
            );
            return log.mock.calls.map(([text]) => String(text));
          };
          try {
            expect(await runCleaner(DAY_MS)).toEqual([
              `使われていないフィードバックの画像: 2件（調べた画像: 4件） ${unusedKeys.join(' ')}`,
            ]);
            expect(await runCleaner(23 * HOUR_MS)).toEqual([
              expect.stringContaining('画像: 0件（調べた画像: 4件）'),
            ]);
            // スクリーンショットは確かめられても、要素の画像の投稿を読めなければ、どちらも数えない
            const failed = await network.withFault(
              ({ path }) =>
                path.startsWith('/feedbacks?') && path.includes('feedback_id=')
                  ? 'fail'
                  : null,
              () => runCleaner(DAY_MS),
            );
            expect(failed).toEqual([
              expect.stringContaining('画像を確かめられませんでした'),
            ]);
          } finally {
            network.restore();
          }
          completeIntegrationCheck(evidence, CLEANER, 'response');
        },
      );
    },
  );
});
