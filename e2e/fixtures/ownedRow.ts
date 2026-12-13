import { isNil } from 'ramda';

import { isDeepStrictEqual } from 'node:util';

import type { FixtureJournal } from './fixtureManifest';
import type { FixtureResource } from './fixtureSchema';

/** reserveしてから1行を作り、返った列が作った値と一致したときだけrecordする。 */
export const createOwnedRow = async (
  journal: FixtureJournal,
  resource: FixtureResource,
  insert: () => PromiseLike<{ error: unknown; data: unknown }>,
  expected: Record<string, unknown>,
  failure: string,
) => {
  await journal.reserve(resource);
  const { error, data } = await insert();
  if (!isNil(error) || !isDeepStrictEqual(data, expected))
    throw new Error(failure);
  await journal.record(resource);
};
