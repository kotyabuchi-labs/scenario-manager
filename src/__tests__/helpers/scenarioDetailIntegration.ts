import { isNil } from 'ramda';
import { expect } from 'vitest';

import { createIntegrationAdminClient } from './integrationFixture';
import { withIntegrationRequest } from './integrationRequest';

import { api } from '@/lib/api/client';
import { readData } from '@/lib/api/readData';

import type { ScenarioSearchIntegrationFixture } from './integrationFixture';

/** 関連セッションの GM */
export const KEEPER = {
  user: 'keeper-only',
  type: 'KEEPER',
  status: 'CONFIRMED',
} as const;

/** 名前からシナリオの ID を引く。 */
export const scenarioIdOf = (
  { search }: ScenarioSearchIntegrationFixture,
  name: string,
) => {
  const id = [...search.nameById].find(([, value]) => value === name)?.[0];
  if (isNil(id)) throw new Error(`シナリオ「${name}」を作っていません。`);
  return id;
};

/** 権限を通さずに、利用者を運営にする。ログインし直さなくても、次の操作から運営として扱われる。 */
export const becomeModerator = async (
  { actors }: ScenarioSearchIntegrationFixture,
  actor: Exclude<keyof ScenarioSearchIntegrationFixture['actors'], 'anonymous'>,
) => {
  const { error } = await createIntegrationAdminClient()
    .from('users')
    .update({ role: 'MODERATOR' })
    .eq('user_id', actors[actor].identity.appUserId);
  expect(error).toBeNull();
};

/** 詳細ページが使う表示データを、利用者の cookie で API から読む。 */
export const openDetail = async (
  fixture: ScenarioSearchIntegrationFixture,
  actor: keyof ScenarioSearchIntegrationFixture['actors'],
  name: string,
) => {
  const detail = await withIntegrationRequest(
    fixture.actors[actor],
    fixture.journal.ownerTag,
    () =>
      readData(
        api.scenarios[':scenarioId'].$get({
          param: { scenarioId: scenarioIdOf(fixture, name) },
        }),
      ),
  );
  if (isNil(detail)) throw new Error('シナリオの詳細を組み立てられません。');
  expect(detail.scenario.name).toBe(name);
  expect(detail.isLoggedIn).toBe(actor !== 'anonymous');
  return detail;
};
