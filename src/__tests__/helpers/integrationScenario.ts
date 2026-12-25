import { NextRequest } from 'next/server';
import { isNil } from 'ramda';
import { z } from 'zod';

import { createIntegrationAdminClient } from './integrationFixture';
import { withIntegrationRequest } from './integrationRequest';

import { POST } from '@/app/api/upload/route';

import type { ScenarioSearchIntegrationFixture } from './integrationFixture';

/** 変わっていないことまで見るため、RLS を通さずに全件を登録順に読む。 */
export const readScenarios = async () => {
  const { data, error } = await createIntegrationAdminClient()
    .from('scenarios')
    .select('*, scenario_tags(tag_id)')
    .order('scenario_id')
    .order('tag_id', { referencedTable: 'scenario_tags' });
  if (!isNil(error) || isNil(data))
    throw new Error('シナリオの行を読み取れませんでした');
  return data;
};

export const PNG_SIGNATURE = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
export const COVER_IMAGE = new File([PNG_SIGNATURE], 'cover.png', {
  type: 'image/png',
});

/** 利用者の cookie で、画像のアップロードの Route Handler を呼ぶ。 */
export const uploadImage = (
  { actors, journal }: ScenarioSearchIntegrationFixture,
  actor: keyof ScenarioSearchIntegrationFixture['actors'],
  file = COVER_IMAGE,
) => {
  const body = new FormData();
  body.append('file', file);
  return withIntegrationRequest(actors[actor], journal.ownerTag, () =>
    POST(
      new NextRequest('http://127.0.0.1/api/upload', { method: 'POST', body }),
    ),
  );
};

/** 表紙の画像を1枚アップロードし、公開の URL と保存先のキーを返す。 */
export const uploadCover = async (
  fixture: ScenarioSearchIntegrationFixture,
  actor: keyof ScenarioSearchIntegrationFixture['actors'],
) => {
  const response = await uploadImage(fixture, actor);
  return z
    .object({ url: z.url(), key: z.string() })
    .parse(await response.json());
};
