import { isNil } from 'ramda';

import { legacyManifestSchema } from './legacy';
import { playwrightTestListLine } from './playwrightTestList';
import {
  testRegistrationsSchema,
  toTestRegistrations,
} from './testRegistrations';

import type { TestRegistrations } from './testRegistrations';

type LegacySelectionInput = {
  legacy: unknown;
  currentLegacy: unknown;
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
export const legacyAppEntries = (registrations: TestRegistrations) =>
  registrations.tests.filter((entry) => entry.profile === 'app');

/**
 * currentLegacyはguard付きdiscover(profile=app)を
 * buildLegacyへ渡して生成する。保存済み登録目録の再代入は実行証跡にならない。
 * tag の無い test と setup は登録目録に載らないので、列挙にあれば止める。
 */
export const validateLegacyDiscovery = ({
  legacy: original,
  currentLegacy: discovered,
}: Pick<LegacySelectionInput, 'legacy' | 'currentLegacy'>) => {
  const legacy = testRegistrationsSchema.parse(original);
  const discoveredLegacy = legacyManifestSchema.parse(discovered);
  const previous = legacyAppEntries(legacy);
  if (previous.length === 0)
    throw new Error('登録目録に app の登録がありません。');
  const unexpected = [
    ...discoveredLegacy.tests,
    ...discoveredLegacy.setups,
    ...discoveredLegacy.registered.filter((entry) => entry.profile !== 'app'),
  ].map(({ key }) => key);
  if (unexpected.length > 0)
    throw new Error(
      `現在の列挙は tag で結んだ app の登録だけを含む必要があります（tag の無い test・setup・app 以外）: ${unexpected.join(', ')}`,
    );
  const currentLegacy = toTestRegistrations(discoveredLegacy);
  const current = new Map(
    legacyAppEntries(currentLegacy).map((entry) => [entry.key, entry]),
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
  return { legacy, currentLegacy };
};

/** rootDir=e2eのPlaywright --test-list用。行番号や正規表現で近似しない。 */
export const createLegacySelection = (input: LegacySelectionInput) => {
  const { currentLegacy } = validateLegacyDiscovery(input);
  const entries = legacyAppEntries(currentLegacy)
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
      throw new Error('旧testのproject/repeatEachを正確に表現できません。');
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

export type { LegacySelectionInput };
