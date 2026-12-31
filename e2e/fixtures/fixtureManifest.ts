import { isNil } from 'ramda';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import {
  fixtureManifestSchema,
  fixtureOwnerSchema,
  fixtureResourceKey,
  fixtureResourceSchema,
} from './fixtureSchema';

import { createHash, randomUUID } from 'node:crypto';
import {
  lstat,
  mkdir,
  open,
  readFile,
  realpath,
  rename,
  unlink,
} from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';

import type { BigIntStats } from 'node:fs';
import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type {
  FixtureCleanup,
  FixtureManifest,
  FixtureOwner,
  FixtureResource,
} from './fixtureSchema';

/** 保存形式に秘密を持ち込まず、同じcase/attemptだけを一つのjournalへ集約する。 */
export const fixtureOwnerTag = (owner: FixtureOwner): string =>
  createHash('sha256')
    .update(JSON.stringify(fixtureOwnerSchema.parse(owner)))
    .digest('hex');

/** reserve完了前は作成禁止。record保存が失敗してもreserve済みIDを復旧に使える。 */
export const createFixtureJournal = async (
  connection: FixtureConnection,
  identity: Omit<FixtureOwner, 'lease'>,
): Promise<FixtureJournal> => {
  await assertFixtureConnection(connection);
  const owner = fixtureOwnerSchema.parse({
    ...identity,
    lease: connection.lease,
  });
  const ownerTag = fixtureOwnerTag(owner);
  const workdir = await realpath(connection.manifest.workdir);
  if (workdir !== resolve(connection.manifest.workdir))
    throw new Error(
      'fixtureのworkdirにsymlinkまたはjunctionを使用できません。',
    );
  const root = join(workdir, 'fixtures');
  await mkdir(root, { recursive: true, mode: 0o700 });
  if ((await lstat(root)).isSymbolicLink() || (await realpath(root)) !== root)
    throw new Error(
      'fixture journalの保存先が所有ディレクトリではありません。',
    );
  const directory = join(root, ownerTag);
  await mkdir(directory, { mode: 0o700 });
  const directoryIdentity = await lstat(directory, { bigint: true });
  const path = join(directory, 'manifest.json');
  let savedIdentity: BigIntStats | undefined;
  // Windowsのウイルス対策等による短時間の共有ロックだけを限定再試行する。
  const renameRetryDelays = [25, 50, 100, 200, 400] as const;
  let manifest = fixtureManifestSchema.parse({
    schemaVersion: 1,
    owner,
    ownerTag,
    resources: [],
    cleanup: null,
  });
  const save = async (value: FixtureManifest, initial = false) => {
    if (
      (await realpath(directory)) !== directory ||
      (await lstat(directory, { bigint: true })).isSymbolicLink()
    )
      throw new Error('fixture journalのディレクトリが置換されています。');
    const contents = `${JSON.stringify(fixtureManifestSchema.parse(value), null, 2)}\n`;
    const temporary = initial ? path : `${path}.${randomUUID()}.tmp`;
    const handle = await open(temporary, 'wx', 0o600);
    try {
      await handle.writeFile(contents, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (!initial) {
      try {
        const temporaryIdentity = await lstat(temporary, { bigint: true });
        for (let attempt = 0; ; attempt += 1) {
          const currentDirectory = await lstat(directory, { bigint: true });
          if (
            (await realpath(directory)) !== directory ||
            currentDirectory.isSymbolicLink() ||
            currentDirectory.dev !== directoryIdentity.dev ||
            currentDirectory.ino !== directoryIdentity.ino
          )
            throw new Error(
              'fixture journalのディレクトリが置換されています。',
            );
          const target = await lstat(path, { bigint: true });
          const pending = await lstat(temporary, { bigint: true });
          if (
            !target.isFile() ||
            target.isSymbolicLink() ||
            target.dev !== savedIdentity?.dev ||
            target.ino !== savedIdentity?.ino ||
            !pending.isFile() ||
            pending.isSymbolicLink() ||
            pending.dev !== temporaryIdentity.dev ||
            pending.ino !== temporaryIdentity.ino
          )
            throw new Error('fixture journalの保存先が置換されています。');
          const saved = fixtureManifestSchema.parse(
            JSON.parse(await readFile(path, 'utf8')),
          );
          if (!isDeepStrictEqual(saved, manifest))
            throw new Error(
              'fixture journalの所有identityまたは内容が変更されています。',
            );
          try {
            await rename(temporary, path);
            // atomic renameはtmpのfile identityを保つ。成功後に追加I/Oを挟まない。
            savedIdentity = temporaryIdentity;
            break;
          } catch (error) {
            const delay = renameRetryDelays[attempt];
            if (
              process.platform !== 'win32' ||
              !(error instanceof Error) ||
              !('code' in error) ||
              (error.code !== 'EPERM' && error.code !== 'EBUSY') ||
              isNil(delay)
            )
              throw error;
            await setTimeout(delay);
          }
        }
      } finally {
        await unlink(temporary).catch(() => undefined);
      }
    }
    if (initial) savedIdentity = await lstat(path, { bigint: true });
  };
  await save(manifest, true);
  // 同一case内で並列作成されても更新を失わない。失敗後のcleanupもqueueを継続する。
  let queue = Promise.resolve();
  const mutate = (change: (current: FixtureManifest) => FixtureManifest) => {
    const task = queue.then(async () => {
      const next = fixtureManifestSchema.parse(
        change(structuredClone(manifest)),
      );
      await save(next);
      manifest = next;
    });
    queue = task.catch(() => undefined);
    return task;
  };
  /** 渡した全件を1回の保存で遷移させる。1件でも不正なら、どれも保存しない。 */
  const transition = async (
    raw: readonly FixtureResource[],
    status: 'reserved' | 'created' | 'removed',
  ) => {
    const resources = raw.map((resource) =>
      fixtureResourceSchema.parse(resource),
    );
    return mutate((current) => {
      const entries = new Map(
        current.resources.map((entry) => [
          fixtureResourceKey(entry.resource),
          entry,
        ]),
      );
      for (const resource of resources) {
        const key = fixtureResourceKey(resource);
        const entry = entries.get(key);
        if (isNil(entry)) {
          if (status !== 'reserved')
            throw new Error('作成前のresource予約がありません。');
          const added = { resource, status };
          current.resources.push(added);
          entries.set(key, added);
        } else {
          if (
            !isDeepStrictEqual(entry.resource, resource) ||
            (entry.status === 'removed' && status !== 'removed')
          )
            throw new Error('resourceの所有identityを変更できません。');
          if (status === 'reserved')
            throw new Error('resourceは予約済みです。');
          entry.status = status;
        }
      }
      current.cleanup = null;
      return current;
    });
  };
  return {
    owner,
    ownerTag,
    path,
    directory,
    reserve: (...resources) => transition(resources, 'reserved'),
    record: (...resources) => transition(resources, 'created'),
    removed: (...resources) => transition(resources, 'removed'),
    snapshot: () => structuredClone(manifest),
    finishCleanup: (cleanup) => mutate((current) => ({ ...current, cleanup })),
  };
};

type FixtureJournal = {
  readonly owner: FixtureOwner;
  readonly ownerTag: string;
  readonly path: string;
  readonly directory: string;
  reserve: (...resources: FixtureResource[]) => Promise<void>;
  record: (...resources: FixtureResource[]) => Promise<void>;
  removed: (...resources: FixtureResource[]) => Promise<void>;
  snapshot: () => FixtureManifest;
  finishCleanup: (cleanup: FixtureCleanup) => Promise<void>;
};
export type { FixtureJournal };
