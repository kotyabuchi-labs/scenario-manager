import { isNil } from 'ramda';

import { playwrightTestListLine } from './playwrightTestList';
import { discoveredRegistrationsSchema } from './testRegistrationDiscovery';
import {
  testRegistrationsSchema,
  toTestRegistrations,
} from './testRegistrations';

import type { TestRegistrations } from './testRegistrations';

type SharedSeedSelectionInput = {
  registrations: unknown;
  discovered: unknown;
  project: string;
  /** 指定した spec だけを流す診断実行用。全登録の照合は省かない。 */
  spec?: string | undefined;
};

type RegisteredEntry = TestRegistrations['tests'][number];

const state = (entry: RegisteredEntry) =>
  JSON.stringify([
    entry.fingerprint,
    entry.expectedStatus,
    entry.annotations.map((value) => JSON.stringify(value)).sort(),
    entry.serialGroup,
    [entry.caseId, entry.variant, entry.binding],
  ]);

/** 同keyの通常case移行後も、既存app suiteの実行義務を列挙する。 */
export const sharedSeedAppEntries = (registrations: TestRegistrations) =>
  registrations.tests.filter((entry) => entry.profile === 'app');

/**
 * discoveredはguard付きdiscover(profile=app)を
 * discoverTestRegistrationsへ渡して生成する。保存済み登録目録の再代入は実行証跡にならない。
 * tag の無い test と setup は登録目録に載らないので、列挙にあれば止める。
 */
export const validateSharedSeedDiscovery = ({
  registrations: original,
  discovered: rawDiscovery,
}: Pick<SharedSeedSelectionInput, 'registrations' | 'discovered'>) => {
  const registrations = testRegistrationsSchema.parse(original);
  const parsedDiscovery = discoveredRegistrationsSchema.parse(rawDiscovery);
  const previous = sharedSeedAppEntries(registrations);
  if (previous.length === 0)
    throw new Error('登録目録に app の登録がありません。');
  const unexpected = [
    ...parsedDiscovery.tests,
    ...parsedDiscovery.setups,
    ...parsedDiscovery.registered.filter((entry) => entry.profile !== 'app'),
  ].map(({ key }) => key);
  if (unexpected.length > 0)
    throw new Error(
      `現在の列挙は tag で結んだ app の登録だけを含む必要があります（tag の無い test・setup・app 以外）: ${unexpected.join(', ')}`,
    );
  const discovered = toTestRegistrations(parsedDiscovery);
  const current = new Map(
    sharedSeedAppEntries(discovered).map((entry) => [entry.key, entry]),
  );
  if (current.size !== previous.length)
    throw new Error('現在の列挙と登録目録のapp登録の集合が一致しません。');
  for (const entry of previous) {
    const found = current.get(entry.key);
    if (isNil(found) || state(found) !== state(entry))
      throw new Error(
        `現在の列挙と登録目録のidentity/本文/状態が一致しません: ${entry.key}`,
      );
  }
  return { registrations, discovered };
};

/** rootDir=e2eのPlaywright --test-list用。行番号や正規表現で近似しない。 */
export const createSharedSeedSelection = (input: SharedSeedSelectionInput) => {
  const { discovered } = validateSharedSeedDiscovery(input);
  const entries = sharedSeedAppEntries(discovered)
    .filter(
      (entry) =>
        entry.project === input.project &&
        (isNil(input.spec) || entry.file === input.spec),
    )
    .sort((left, right) =>
      left.key < right.key ? -1 : left.key > right.key ? 1 : 0,
    );
  if (entries.length === 0)
    throw new Error('選択対象のprojectまたはspecがありません。');
  const lines = entries.map((entry) => {
    if (
      !entry.project ||
      !entry.file.startsWith('e2e/') ||
      entry.repeatEachIndex !== 0
    )
      throw new Error(
        '共有 seed の test のproject/repeatEachを正確に表現できません。',
      );
    return playwrightTestListLine('e2e', entry);
  });
  if (new Set(lines).size !== lines.length)
    throw new Error('test-listの選択行が重複しています。');
  return {
    project: input.project,
    entries,
    keys: entries.map((entry) => entry.key),
    testList: `${lines.join('\n')}\n`,
  };
};

export type { SharedSeedSelectionInput };
