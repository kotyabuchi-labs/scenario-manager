import { afterEach, describe, expect, it, vi } from 'vitest';

import { appendGitFixtureConfig } from './fixtures/gitFixtureConfig';
import {
  commitGitFixture,
  registerGitFixtureTemplates,
  removeFixtureRoot,
} from './fixtures/gitFixtureTemplates';
import { legacyKey } from './legacy';
import { verifyLegacyOrigins } from './legacyOrigin';
import { readRevisionFile } from './trustedRevision';

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

vi.mock('./trustedRevision', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./trustedRevision')>();
  return { ...actual, readRevisionFile: vi.fn(actual.readRevisionFile) };
});

const roots: string[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  for (const root of roots.splice(0)) removeFixtureRoot(root);
});

const registration = () => {
  const test = {
    file: 'e2e/original.spec.ts',
    titlePath: ['元のsuite', '元のtest'],
    project: 'chromium',
    repeatEachIndex: 0,
    expectedStatus: 'passed' as const,
    annotations: [],
    profile: 'app',
    fingerprint: 'a'.repeat(64),
    serialGroup: null,
  };
  return { ...test, key: legacyKey(test.profile, test) };
};

const MANIFEST = 'e2e/ledger/legacy-tests.generated.json';
const BUCKETS = ['tests', 'registered', 'setups'] as const;
type Bucket = (typeof BUCKETS)[number];

const runGit = (root: string, ...args: string[]) =>
  execFileSync('git', ['-C', root, ...args], {
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
const writeFixtureFile = (root: string, file: string, contents: string) => {
  const target = join(root, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, contents);
};

const manifestFor = (bucket: Bucket) => {
  const original = registration();
  return {
    schemaVersion: 1,
    tests: bucket === 'tests' ? [original] : [],
    registered:
      bucket === 'registered'
        ? [
            {
              ...original,
              caseId: 'old',
              variant: 'default',
              binding: 'binding',
            },
          ]
        : [],
    setups: bucket === 'setups' ? [original] : [],
    groups: [],
  };
};

// manifest の種類ごとに、manifest を1回 commit した雛形を作る。
const copyTemplate = registerGitFixtureTemplates(
  'e2e-legacy-origin-',
  BUCKETS,
  (root, bucket: Bucket) => {
    runGit(root, 'init', '--template=', '--object-format=sha1');
    appendGitFixtureConfig(root, 'Origin fixture');
    writeFixtureFile(root, MANIFEST, JSON.stringify(manifestFor(bucket)));
    return { root, revision: commitGitFixture(root) };
  },
);

const fixture = (bucket: Bucket = 'tests') => {
  const { root, template } = copyTemplate(bucket);
  roots.push(root);
  const git = (...args: string[]) => runGit(root, ...args);
  const write = (file: string, contents: string) =>
    writeFixtureFile(root, file, contents);
  const commit = () => commitGitFixture(root);
  // 雛形にcommitしたmanifestと同じ内容を、テストが書き換えられる新しいobjectで持つ。
  const manifest = manifestFor(bucket);
  const original = registration();
  const writeManifest = () => write(MANIFEST, JSON.stringify(manifest));
  const { revision } = template;
  const entry = {
    key: original.key,
    fingerprint: original.fingerprint,
    disposition: 'replacement' as const,
    reason: '隔離appで置換',
    origin: { revision, registration: structuredClone(original) },
    replacement: { caseId: 'case', variant: 'default', binding: 'binding' },
  };
  const execution = { schemaVersion: 1, entries: [entry] };
  return {
    root,
    git,
    write,
    commit,
    manifest,
    writeManifest,
    revision,
    entry,
    execution,
  };
};

// 雛形を複製したあとも、テストの中で commit や checkout を行い git を何度も起動する。Windowsでは
// 起動が重く、負荷が重なると既定の5秒を超えるため、gitを起動するテストと同じ上限にする。
describe('replacement originのGit object証明', { timeout: 30_000 }, () => {
  it('同じrevisionは一度だけ取得し、working treeの偽造を参照しない', async () => {
    const input = fixture();
    input.write('e2e/ledger/legacy-tests.generated.json', '{}');
    input.execution.entries.push(structuredClone(input.entry));
    await expect(
      verifyLegacyOrigins(input.root, input.execution),
    ).resolves.toBeUndefined();
    expect(readRevisionFile).toHaveBeenCalledTimes(1);
  });

  it('通常legacyにはGit object読取もGit repositoryも不要', async () => {
    await expect(
      verifyLegacyOrigins('missing-repository', {
        schemaVersion: 1,
        entries: [
          { key: 'legacy', fingerprint: 'a'.repeat(64), disposition: 'local' },
        ],
      }),
    ).resolves.toBeUndefined();
    expect(readRevisionFile).not.toHaveBeenCalled();
  });

  it.each([
    'fingerprint',
    'expectedStatus',
    'annotations',
    'serialGroup',
  ] as const)('旧登録の%sが異なれば拒否する', async (field) => {
    const input = fixture();
    Object.assign(input.entry.origin.registration, {
      [field]: {
        fingerprint: 'b'.repeat(64),
        expectedStatus: 'failed',
        annotations: [{ type: 'note', description: '偽造' }],
        serialGroup: '偽造',
      }[field],
    });
    await expect(
      verifyLegacyOrigins(input.root, input.execution),
    ).rejects.toThrow('旧app登録');
  });

  it('executionのfingerprintが元bodyと異なれば拒否する', async () => {
    const input = fixture();
    input.entry.fingerprint = 'b'.repeat(64);
    await expect(
      verifyLegacyOrigins(input.root, input.execution),
    ).rejects.toThrow('旧app登録');
  });

  it.each([
    'registered',
    'setups',
  ] as const)('%sからの付け替えを拒否する', async (bucket) => {
    const input = fixture(bucket);
    await expect(
      verifyLegacyOrigins(input.root, input.execution),
    ).rejects.toThrow('旧app登録');
  });

  it('未来commitと別branchのcommitを拒否する', async () => {
    const input = fixture();
    input.write('future.txt', 'future');
    const future = input.commit();
    input.git('checkout', '--detach', input.revision);
    input.entry.origin.revision = future;
    await expect(
      verifyLegacyOrigins(input.root, input.execution),
    ).rejects.toThrow('祖先');
    input.write('other.txt', 'other');
    input.commit();
    await expect(
      verifyLegacyOrigins(input.root, input.execution),
    ).rejects.toThrow('祖先');
  });

  it('graftで偽装した別branchの祖先を拒否し、正当な祖先は維持する', async () => {
    const input = fixture();
    input.write('forged.txt', 'forged');
    const forged = input.commit();
    input.git('checkout', '--detach', input.revision);
    input.write('head.txt', 'head');
    const head = input.commit();
    input.write('.git/info/grafts', `${head} ${forged}\n`);
    // 実Gitがgraftを尊重して偽祖先を認めるfixtureであることを確認する。
    expect(
      input.git(
        '--no-replace-objects',
        'merge-base',
        '--is-ancestor',
        forged,
        'HEAD',
      ),
    ).toBe('');
    input.entry.origin.revision = forged;
    await expect(
      verifyLegacyOrigins(input.root, input.execution),
    ).rejects.toThrow('祖先');
    input.entry.origin.revision = input.revision;
    await expect(
      verifyLegacyOrigins(input.root, input.execution),
    ).resolves.toBeUndefined();
  });

  it('存在しないobjectとmanifest欠落を拒否する', async () => {
    const input = fixture();
    input.entry.origin.revision = '0'.repeat(40);
    await expect(
      verifyLegacyOrigins(input.root, input.execution),
    ).rejects.toThrow('祖先');
    input.git('rm', 'e2e/ledger/legacy-tests.generated.json');
    input.entry.origin.revision = input.commit();
    await expect(
      verifyLegacyOrigins(input.root, input.execution),
    ).rejects.toThrow('manifest');
  });

  it('外部GIT_DIRとreplace refを無効化して元objectを照合する', async () => {
    const input = fixture();
    input.manifest.tests[0] = {
      ...input.entry.origin.registration,
      fingerprint: 'b'.repeat(64),
    };
    input.writeManifest();
    const replacement = input.commit();
    input.git('replace', input.revision, replacement);
    vi.stubEnv('GIT_DIR', join(input.root, 'missing-git'));
    await expect(
      verifyLegacyOrigins(input.root, input.execution),
    ).resolves.toBeUndefined();
  });
});
