import { isNil } from 'ramda';

import {
  type GitSnapshotCapture,
  type GitSnapshotRevision,
  getSnapshotFiles,
} from './gitSnapshot';
import { buildInventory } from './inventory';
import { loadProductAndStorySources } from './source';
import { createStablePackageSystem } from './sourceSnapshotSystem';

import { createHash } from 'node:crypto';

const decodeSource = (bytes: Buffer) => {
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return bytes.toString('utf16le', 2);
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return Buffer.from(bytes.subarray(2)).swap16().toString('utf16le');
  return bytes.toString('utf8').replace(/^\uFEFF/, '');
};

const snapshotInputDigest = (
  root: string,
  files: ReadonlySet<string>,
  read: (path: string) => Buffer | undefined,
) => {
  const hash = createHash('sha256');
  const length = Buffer.alloc(4);
  const append = (bytes: Buffer) => {
    length.writeUInt32BE(bytes.length);
    hash.update(length).update(bytes);
  };
  append(Buffer.from(root));
  for (const path of [...files].sort()) {
    const bytes = read(path);
    if (isNil(bytes)) return undefined;
    append(Buffer.from(path));
    append(bytes);
  }
  return hash.digest('hex');
};

/**
 * 各時点の既存extractorを動かし、旧aliasや削除された依存を別々に保つ。
 * 同一入力の結果は共有されるため、返却Inventoryは読み取り専用として扱う。
 */
export const buildSnapshotInventories = (capture: GitSnapshotCapture) => {
  if (
    capture.snapshot.reasons.some(
      ({ code }) => code === 'DEPENDENCY_INPUT_CHANGED',
    )
  )
    throw new Error(
      '依存が変わった時点のgraphは現在のnode_modulesで構築できません',
    );
  const packages = createStablePackageSystem();
  const inventoriesByInput = new Map<
    string,
    ReturnType<typeof buildInventory>
  >();
  const build = (revision: GitSnapshotRevision) => {
    const input = getSnapshotFiles(capture, revision);
    input.preload?.();
    const files = new Set(input.files);
    const digest = snapshotInputDigest(input.root, files, input.read);
    // 参照先の欠落を空ファイルと同一視せず、従来の解析に委ねる。
    if (!isNil(digest)) {
      const cached = inventoriesByInput.get(digest);
      if (!isNil(cached)) return cached;
    }
    const snapshot = {
      files,
      packages: packages.system,
      read: (path: string) => {
        const bytes = input.read(path);
        return bytes === undefined ? undefined : decodeSource(bytes);
      },
    };
    const inventory = buildInventory(
      ...loadProductAndStorySources(input.root, snapshot),
    );
    if (!isNil(digest)) inventoriesByInput.set(digest, inventory);
    return inventory;
  };
  const inventories = {
    base: build('base'),
    head: build('head'),
    index: build('index'),
    working: build('working'),
  };
  packages.assertUnchanged();
  return inventories;
};
