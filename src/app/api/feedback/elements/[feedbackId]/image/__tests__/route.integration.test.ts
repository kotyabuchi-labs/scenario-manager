import { describe, expect, test } from 'vitest';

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

            const response = await withIntegrationRequest(
              fixture.actors[kind],
              fixture.journal.ownerTag,
              () =>
                GET(new Request('http://localhost/'), {
                  params: Promise.resolve({ feedbackId }),
                }),
            );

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
