import { describe, expect, it } from 'vitest';

import {
  createLegacyManifestFixture,
  currentLegacyFixture,
} from './fixtures/legacyManifest';
import { legacyKey } from './legacy';
import {
  testRegistrationsSchema,
  toTestRegistrations,
} from './testRegistrations';

describe('tag で結んだ test の登録目録', () => {
  it('列挙した目録から、tag の付いた登録と serial suite だけを写す', () => {
    const legacy = currentLegacyFixture(createLegacyManifestFixture());
    const [registered] = legacy.registered;
    if (registered === undefined) throw new Error('fixture不足');
    const untagged = {
      ...registered,
      titlePath: ['tag の無い test'],
      key: '',
    };
    untagged.key = legacyKey(untagged.profile, untagged);
    const {
      caseId: _caseId,
      variant: _variant,
      binding: _binding,
      ...rest
    } = untagged;
    legacy.tests.push(rest);
    legacy.setups.push({
      ...rest,
      titlePath: ['setup'],
      key: legacyKey(rest.profile, { ...rest, titlePath: ['setup'] }),
    });
    legacy.groups.push({
      id: 'serial:fixture',
      profile: 'app',
      project: registered.project,
      file: registered.file,
      reason: '直列',
      testKeys: [registered.key],
    });
    expect(toTestRegistrations(legacy)).toEqual({
      schemaVersion: 1,
      tests: legacy.registered,
      groups: legacy.groups,
    });
  });

  it('同じ登録の重複と、フィールドと合わない key を拒否する', () => {
    const { tests, groups } = createLegacyManifestFixture();
    const [first] = tests;
    if (first === undefined) throw new Error('fixture不足');
    const parse = (rows: typeof tests) =>
      testRegistrationsSchema.safeParse({
        schemaVersion: 1,
        tests: rows,
        groups,
      });
    expect(parse(tests).success).toBe(true);
    expect(parse([...tests, first]).error?.message).toMatch(/重複/u);
    expect(
      parse([{ ...first, titlePath: ['別の名前'] }, ...tests.slice(1)]).error
        ?.message,
    ).toMatch(/一致しません/u);
  });
});
