import { beforeAll, describe, expect, it } from 'vitest';

import { verifyDiscordRequest } from '../verify';

const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');

let publicKeyHex = '';
let privateKey: CryptoKey;

const sign = async (message: string) =>
  toHex(
    await crypto.subtle.sign(
      { name: 'Ed25519' },
      privateKey,
      new TextEncoder().encode(message),
    ),
  );

beforeAll(async () => {
  const keyPair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  privateKey = keyPair.privateKey;
  publicKeyHex = toHex(await crypto.subtle.exportKey('raw', keyPair.publicKey));
});

describe('verifyDiscordRequest', () => {
  const timestamp = '1733700000';
  const body = '{"type":1}';

  it('正しい署名なら true を返す', async () => {
    const signatureHex = await sign(timestamp + body);
    expect(
      await verifyDiscordRequest({
        publicKeyHex,
        signatureHex,
        timestamp,
        body,
      }),
    ).toBe(true);
  });

  it('ボディが改ざんされていたら false を返す', async () => {
    const signatureHex = await sign(timestamp + body);
    expect(
      await verifyDiscordRequest({
        publicKeyHex,
        signatureHex,
        timestamp,
        body: '{"type":2}',
      }),
    ).toBe(false);
  });

  it('タイムスタンプが異なれば false を返す', async () => {
    const signatureHex = await sign(timestamp + body);
    expect(
      await verifyDiscordRequest({
        publicKeyHex,
        signatureHex,
        timestamp: '1733700001',
        body,
      }),
    ).toBe(false);
  });

  it('署名ヘッダーが無ければ false を返す', async () => {
    expect(
      await verifyDiscordRequest({
        publicKeyHex,
        signatureHex: null,
        timestamp,
        body,
      }),
    ).toBe(false);
  });

  it('署名が16進でなければ例外を出さず false を返す', async () => {
    expect(
      await verifyDiscordRequest({
        publicKeyHex,
        signatureHex: 'not-hex',
        timestamp,
        body,
      }),
    ).toBe(false);
  });

  it('公開鍵の長さが不正なら例外を出さず false を返す', async () => {
    const signatureHex = await sign(timestamp + body);
    expect(
      await verifyDiscordRequest({
        publicKeyHex: 'abcd',
        signatureHex,
        timestamp,
        body,
      }),
    ).toBe(false);
  });
});
