import { afterEach, describe, expect, test, vi } from 'vitest';

import { GET } from '../route';

import { failLookup } from '@/__tests__/helpers/failLookup';
import { sendPostWithImages } from '@/__tests__/helpers/feedbackPosts';
import { imageFile } from '@/__tests__/helpers/imageFile';
import { storedObjects } from '@/__tests__/helpers/integrationBucket';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withNotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { deleteFeedbackAction } from '@/app/(main)/feedback/actions';
import { putScreenshot } from '@/lib/storage/feedbackScreenshots';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const API = 'api:src/app/api/feedback/screenshots/[...key]/route.ts#GET';

/** 画像を返してよいかを確かめるための問い合わせ。どれが失敗しても、画像を返してはいけない。 */
const PERMISSION_LOOKUPS = [
  ['/auth/v1/user', '利用者を確認できませんでした'],
  ['/rest/v1/rpc/get_current_user', '利用者を確認できませんでした'],
  ['/rest/v1/feedbacks', '画像を取得できませんでした'],
] as const;

const requestScreenshot = (
  { actors, journal }: NotificationIntegrationFixture,
  kind: 'anonymous' | 'creator-only' | 'outsider' | 'moderator',
  key: string,
  prepare?: () => void,
) =>
  withIntegrationRequest(actors[kind], journal.ownerTag, () => {
    prepare?.();
    return GET(new Request('http://localhost/'), {
      params: Promise.resolve({ key: key.split('/') }),
    });
  });

const bytesOf = async (body: Blob | Response) =>
  new Uint8Array(await body.arrayBuffer());

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.sequential('添付の画像の取得APIの利用者JWT境界', () => {
  test(
    '投稿に添付された画像でも、未ログインには返さない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-screenshot-login',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        async (fixture, evidence) => {
          const { screenshotKey: key } = await sendPostWithImages(fixture);

          const response = await requestScreenshot(fixture, 'anonymous', key);

          expect(response.status).toBe(401);
          expect(await response.json()).toEqual({
            error: 'ログインが必要です',
          });
          completeIntegrationCheck(evidence, API, 'authorization');
        },
      );
    },
  );

  test(
    '添付された画像をほかの利用者に返し、投稿からの参照を確かめられない間は503を返す',
    {
      meta: {
        ledger: {
          caseId: 'feedback-screenshot-member',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        async (fixture, evidence) => {
          const { screenshotKey: key } = await sendPostWithImages(fixture);

          const response = await requestScreenshot(fixture, 'outsider', key);

          expect(response.status).toBe(200);
          expect(response.headers.get('content-type')).toBe('image/png');
          expect(await bytesOf(response)).toEqual(
            await bytesOf(imageFile('image/png')),
          );

          for (const [path, error] of PERMISSION_LOOKUPS) {
            const refused = await requestScreenshot(
              fixture,
              'outsider',
              key,
              () => failLookup(path),
            );
            vi.unstubAllGlobals();
            expect(refused.status, path).toBe(503);
            // 画像も、障害の中身も返さない
            expect(await refused.json(), path).toEqual({
              error,
            });
          }
          completeIntegrationCheck(evidence, API, 'authorization');
        },
      );
    },
  );

  test(
    '保存先にあっても、どの投稿にも添付されていない画像は返さない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-screenshot-unreferenced',
          variant: 'unreferenced',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        async (fixture, evidence) => {
          const stored = await putScreenshot(imageFile('image/png'));
          if (!stored.success) throw stored.error;
          expect(storedObjects().map(({ key }) => key)).toEqual([stored.data]);

          const response = await requestScreenshot(
            fixture,
            'outsider',
            stored.data,
          );

          expect(response.status).toBe(404);
          expect(await response.text()).toBe('');
          completeIntegrationCheck(evidence, API, 'authorization');
        },
      );
    },
  );

  test(
    '投稿を消すと、添付されていた画像は投稿者にも運営にも返さない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-screenshot-deleted',
          variant: 'deleted-post',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const { feedbackId, screenshotKey: key } =
            await sendPostWithImages(fixture);
          const members = ['creator-only', 'outsider', 'moderator'] as const;
          for (const kind of members)
            expect(
              (await requestScreenshot(fixture, kind, key)).status,
              kind,
            ).toBe(200);

          const deleted = await withIntegrationRequest(
            fixture.actors['creator-only'],
            fixture.journal.ownerTag,
            () => deleteFeedbackAction(feedbackId, false),
          );
          expect(deleted.success).toBe(true);

          for (const kind of members) {
            const response = await requestScreenshot(fixture, kind, key);
            expect(response.status, kind).toBe(404);
            expect(await response.text(), kind).toBe('');
          }
          expect(
            (await requestScreenshot(fixture, 'anonymous', key)).status,
          ).toBe(401);
          completeIntegrationCheck(evidence, API, 'authorization');
        },
      );
    },
  );
});
