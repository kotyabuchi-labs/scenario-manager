import { describe, expect, it } from 'vitest';

import {
  LedgerRebaselineApprovalError,
  pendingAdditionsDigest,
  verifyLedgerRebaselineApproval,
} from './ledgerRebaseline';

import { createHash } from 'node:crypto';

const additions = {
  core: ['core-z', 'core-a'],
  surface: ['surface-z', 'surface-a'],
};
const digest = pendingAdditionsDigest(additions);
const entry = { digest, note: '' };
const request = {
  entry,
  core: ['core-a', 'core-z'],
  surface: ['surface-a', 'surface-z'],
};

describe('増えた保留の作り直し承認', () => {
  it('昇順の集合とスキーマ版を改行付きのJSONとしてハッシュする', () => {
    const payload = {
      schemaVersion: 1,
      core: ['core-a', 'core-z'],
      surface: ['surface-a', 'surface-z'],
    };
    expect(digest).toBe(
      createHash('sha256')
        .update(`${JSON.stringify(payload)}\n`)
        .digest('hex'),
    );
    expect(pendingAdditionsDigest(payload)).toBe(digest);
  });

  it('他のPRの承認が前後にあっても一致するdigestがあれば通る', () => {
    const raw = JSON.stringify([
      { digest: 'a'.repeat(64), note: 'PR #42' },
      { digest },
      { digest: 'b'.repeat(64), note: 'PR #43' },
    ]);
    expect(() => verifyLedgerRebaselineApproval(additions, raw)).not.toThrow();
  });

  it('digestの重複を受け入れ、noteを照合に使わない', () => {
    const raw = JSON.stringify([
      { digest, note: 'PR #42' },
      { digest, note: 'あ'.repeat(200) },
    ]);
    expect(() => verifyLedgerRebaselineApproval(additions, raw)).not.toThrow();
  });

  it('追加が1件違えば新しいdigestを求め、生の承認値は返さない', () => {
    const changed = { ...additions, surface: ['surface-a'] };
    const changedDigest = pendingAdditionsDigest(changed);
    const raw = JSON.stringify([{ digest, note: '非公開メモ' }]);
    expect(changedDigest).not.toBe(digest);
    const verify = () => verifyLedgerRebaselineApproval(changed, raw);
    expect(verify).toThrow(LedgerRebaselineApprovalError);
    expect(verify).toThrow(
      expect.objectContaining({
        reason: 'unmatched',
        request: {
          ...request,
          entry: { digest: changedDigest, note: '' },
          surface: ['surface-a'],
        },
      }),
    );
    expect(verify).not.toThrow(/非公開メモ/u);
    expect(verify).not.toThrow(digest);
  });

  it.each([
    undefined,
    '',
    '  ',
    '[]',
  ])('承認なし（%j）なら追加項目の承認を求める', (raw) => {
    expect(() => verifyLedgerRebaselineApproval(additions, raw)).toThrow(
      expect.objectContaining({ reason: 'missing', request }),
    );
  });

  it.each([
    '{',
    'null',
    JSON.stringify({
      base: 'a'.repeat(40),
      head: 'b'.repeat(40),
      pendingDigest: digest,
      baselineDigest: digest,
    }),
    JSON.stringify([{ digest: digest.slice(1) }]),
    JSON.stringify([{ digest: 'g'.repeat(64) }]),
    JSON.stringify([{ digest, note: 'a'.repeat(201) }]),
    JSON.stringify([{ digest, note: 1 }]),
    JSON.stringify([entry, { digest, extra: '余分なキー' }]),
  ])('不正な承認形式（%j）を拒否する', (raw) => {
    expect(() => verifyLedgerRebaselineApproval(additions, raw)).toThrow(
      expect.objectContaining({ reason: 'invalid', request }),
    );
  });

  it.each([
    undefined,
    '{',
  ])('保留の増加が無い場合は承認（%j）を読まない', (raw) => {
    expect(() =>
      verifyLedgerRebaselineApproval({ core: [], surface: [] }, raw),
    ).not.toThrow();
  });
});
