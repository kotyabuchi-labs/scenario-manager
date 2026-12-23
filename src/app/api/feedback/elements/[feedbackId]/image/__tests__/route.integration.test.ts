import { afterEach, describe, expect, test, vi } from 'vitest';

import { GET } from '../route';

import { sendPostWithImages } from '@/__tests__/helpers/feedbackPosts';
import { imageFile } from '@/__tests__/helpers/imageFile';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withNotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

const API = 'api:src/app/api/feedback/elements/[feedbackId]/image/route.ts#GET';
const ROUTE = 'route:src/app/api/feedback/elements/[feedbackId]/image/route.ts';

const cases = [
  { kind: 'anonymous', title: '未ログイン', status: 401 },
  { kind: 'creator-only', title: '投稿者本人', status: 404 },
  { kind: 'outsider', title: 'ほかの利用者', status: 404 },
  { kind: 'moderator', title: '運営', status: 200 },
] as const;

/** 画像を見せてよい相手かを確かめるための問い合わせ。どれが失敗しても、画像を返してはいけない。 */
const PERMISSION_LOOKUPS = [
  '/auth/v1/user',
  '/rest/v1/rpc/get_current_user',
  '/rest/v1/feedback_elements',
];

/** 指定した問い合わせだけを、サーバーの障害にする。 */
const failLookup = (path: string) => {
  const send = globalThis.fetch;
  vi.stubGlobal('fetch', (async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    return url.pathname === path
      ? Response.json({ message: `${path}の障害` }, { status: 500 })
      : send(input, init);
  }) satisfies typeof fetch);
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.sequential('要素の画像の取得APIの利用者JWT境界', () => {
  for (const { kind, title, status } of cases) {
    test(
      `${title}が要素の画像を取得すると ${status} を返す`,
      {
        meta: {
          ledger: {
            caseId:
              kind === 'moderator'
                ? 'feedback-element-image-moderator'
                : 'feedback-element-image',
            variant: kind,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withNotificationIntegrationFixture(
          context,
          [{ role: 'operator', actor: kind }],
          async (fixture, evidence) => {
            const image = imageFile('image/webp', 90);
            const { feedbackId } = await sendPostWithImages(fixture, image);

            const requestImage = (prepare?: () => void) =>
              withIntegrationRequest(
                fixture.actors[kind],
                fixture.journal.ownerTag,
                () => {
                  prepare?.();
                  return GET(new Request('http://localhost/'), {
                    params: Promise.resolve({ feedbackId }),
                  });
                },
              );
            const response = await requestImage();

            expect(response.status).toBe(status);
            const body = new Uint8Array(await response.arrayBuffer());
            const sent = new Uint8Array(await image.arrayBuffer());
            if (kind === 'moderator') {
              expect(body).toEqual(sent);
              expect(Object.fromEntries(response.headers)).toMatchObject({
                'content-type': 'image/webp',
                'cache-control': 'private, no-store',
                'x-content-type-options': 'nosniff',
              });
              for (const path of PERMISSION_LOOKUPS) {
                const refused = await requestImage(() => failLookup(path));
                vi.unstubAllGlobals();
                expect(refused.status, path).toBe(503);
                // 画像も、障害の中身も返さない
                expect(await refused.json(), path).toEqual({
                  error:
                    expect.stringMatching(/時間をおいて再度お試しください$/),
                });
              }
              completeIntegrationCheck(evidence, API, 'response');
              completeIntegrationCheck(evidence, ROUTE, 'response');
            } else {
              expect(new TextDecoder().decode(body)).toBe(
                kind === 'anonymous' ? '{"error":"ログインが必要です"}' : '',
              );
            }
            completeIntegrationCheck(evidence, API, 'authorization');
          },
        );
      },
    );
  }
});
