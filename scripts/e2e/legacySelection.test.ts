import { describe, expect, it } from 'vitest';

import {
  createLegacyManifestFixture,
  currentLegacyFixture,
} from './fixtures/legacyManifest';
import { legacyKey } from './legacy';
import {
  createLegacySelection,
  validateLegacyDiscovery,
} from './legacySelection';

const legacy = createLegacyManifestFixture();
const input = () => ({
  legacy: structuredClone(legacy),
  currentLegacy: currentLegacyFixture(legacy),
  project: 'chromium',
});

describe('旧testのexact選択', () => {
  it.each([
    'missing',
    'fingerprint',
    'caseId',
    'variant',
    'binding',
  ] as const)('現在の登録の%s改変を拒否する', (mode) => {
    const value = input();
    const first = value.currentLegacy.registered[0];
    if (!first) throw new Error('fixtureが空です。');
    if (mode === 'missing') value.currentLegacy.registered.pop();
    else if (mode === 'fingerprint') first.fingerprint = '0'.repeat(64);
    else first[mode] = 'different';
    expect(() => createLegacySelection(value)).toThrow();
  });
  it('全登録を照合したうえで、projectごとに登録をすべて選ぶ', () => {
    const value = input();
    const selections = [
      'chromium',
      'mobile-chrome',
      'chromium-auth',
      'mobile-chrome-auth',
    ].map((project) => createLegacySelection({ ...value, project }));
    expect(selections.map((selection) => selection.keys.length)).toEqual([
      3, 3, 2, 2,
    ]);
    const selected = createLegacySelection(value);
    expect(
      selected.entries.every((entry) => entry.project === 'chromium'),
    ).toBe(true);
    expect(selected.testList.split('\n').filter(Boolean)).toEqual(
      selected.entries.map(
        (entry) =>
          `[${entry.project}] › ${entry.file.slice(4)} › ${entry.titlePath.join(' › ')}`,
      ),
    );
  });

  it('specを指定すると、全登録を照合したうえでそのファイルのtestだけを選ぶ', () => {
    const value = input();
    const spec = 'e2e/smoke.spec.ts';
    const all = createLegacySelection(value);
    const selection = createLegacySelection({ ...value, spec });
    expect(selection.entries.length).toBeGreaterThan(0);
    expect(selection.keys).toEqual(
      all.entries
        .filter((entry) => entry.file === spec)
        .map((entry) => entry.key),
    );
    expect(selection.keys.length).toBeLessThan(all.keys.length);
    expect(() =>
      createLegacySelection({ ...value, spec: 'e2e/unknown.spec.ts' }),
    ).toThrow('選択対象');
  });

  it.each([
    'missing',
    'extra',
    'fingerprint',
    'status',
    'annotation',
    'setup',
    'untagged',
    'profile',
  ] as const)('現在discoveryの%s差異を拒否する', (mode) => {
    const value = input();
    const first = value.currentLegacy.registered[0];
    if (!first) throw new Error('fixtureが空です。');
    if (mode === 'missing') value.currentLegacy.registered.pop();
    if (mode === 'extra') {
      const extra = { ...first, titlePath: ['追加', '登録'] };
      extra.key = legacyKey('app', extra);
      value.currentLegacy.registered.push(extra);
    }
    if (mode === 'fingerprint') first.fingerprint = '0'.repeat(64);
    if (mode === 'status') first.expectedStatus = 'failed';
    if (mode === 'annotation') first.annotations.push({ type: 'skip' });
    if (mode === 'setup') {
      const { caseId, variant, binding, ...entry } = first;
      const setup = { ...entry, titlePath: ['準備'] };
      setup.key = legacyKey('app', setup);
      value.currentLegacy.setups = [setup];
    }
    if (mode === 'untagged') {
      const { caseId, variant, binding, ...entry } = first;
      const untagged = { ...entry, titlePath: ['tag の無い test'] };
      untagged.key = legacyKey('app', untagged);
      value.currentLegacy.tests = [untagged];
    }
    if (mode === 'profile') {
      first.profile = 'storybook';
      first.key = legacyKey(first.profile, first);
    }
    expect(() => validateLegacyDiscovery(value)).toThrow(
      mode === 'setup' || mode === 'untagged' || mode === 'profile'
        ? 'tag で結んだ app の登録だけ'
        : undefined,
    );
  });

  it.each([
    'separator',
    'newline',
    'whitespace',
    'repeat',
    'file',
    'project',
  ] as const)('test-listに正確に表現できない%sを拒否する', (mode) => {
    const value = input();
    const first = value.legacy.tests[0];
    if (!first) throw new Error('fixtureが空です。');
    if (mode === 'separator') first.titlePath = ['a › b', 'test'];
    if (mode === 'newline') first.titlePath = ['a\nb', 'test'];
    if (mode === 'whitespace') first.titlePath = [' padded ', 'test'];
    if (mode === 'repeat') first.repeatEachIndex = 1;
    if (mode === 'file') first.file = 'e2e/../outside.spec.ts';
    if (mode === 'project') first.project = 'bad]name';
    first.key = legacyKey('app', first);
    value.currentLegacy = currentLegacyFixture(value.legacy);
    value.project = first.project;
    expect(() => createLegacySelection(value)).toThrow();
  });

  it('重複登録・未知projectを拒否する', () => {
    const value = input();
    const first = value.currentLegacy.registered[0];
    if (!first) throw new Error('fixtureが空です。');
    value.currentLegacy.registered.push(first);
    expect(() => createLegacySelection(value)).toThrow();
    expect(() =>
      createLegacySelection({ ...input(), project: 'unknown' }),
    ).toThrow();
  });
});
