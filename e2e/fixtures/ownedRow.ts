import { isNil } from 'ramda';

import { isDeepStrictEqual } from 'node:util';

import type { FixtureJournal } from './fixtureManifest';
import type { FixtureResource } from './fixtureSchema';

/**
 * reserveしてから1回の要求で行を作り、返った列が作った値と一致したときだけrecordする。
 * insert が1行を返すなら expected は1行ぶん、配列を返すなら作った順の配列で渡す。
 */
export const createOwnedRows = async (
  journal: FixtureJournal,
  resources: readonly FixtureResource[],
  insert: () => PromiseLike<{ error: unknown; data: unknown }>,
  expected: Record<string, unknown> | Record<string, unknown>[],
  failure: string,
) => {
  await journal.reserve(...resources);
  const { error, data } = await insert();
  if (!isNil(error) || !isDeepStrictEqual(data, expected))
    throw new Error(failure);
  await journal.record(...resources);
};
