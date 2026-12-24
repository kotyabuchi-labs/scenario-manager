import { isNil } from 'ramda';
import { expect } from 'vitest';

import { withIntegrationRequest } from './integrationRequest';

import { getScenarioDetailViewModel } from '@/app/(main)/scenarios/[id]/viewModel';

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

/** 詳細ページが使う表示データを、利用者の cookie で組み立てる。 */
export const openDetail = async (
  fixture: ScenarioSearchIntegrationFixture,
  actor: keyof ScenarioSearchIntegrationFixture['actors'],
  name: string,
) => {
  const detail = await withIntegrationRequest(
    fixture.actors[actor],
    fixture.journal.ownerTag,
    () => getScenarioDetailViewModel(scenarioIdOf(fixture, name)),
  );
  if (isNil(detail)) throw new Error('シナリオの詳細を組み立てられません。');
  expect(detail.scenario.name).toBe(name);
  expect(detail.isLoggedIn).toBe(actor !== 'anonymous');
  return detail;
};
