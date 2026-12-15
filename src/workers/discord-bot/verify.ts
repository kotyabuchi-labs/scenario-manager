import { isNil } from 'ramda';

const HEX_PATTERN = /^(?:[0-9a-f]{2})+$/i;

/** 16進文字列をバイト列に変換する。不正な形式なら null */
const hexToBytes = (hex: string): Uint8Array<ArrayBuffer> | null => {
  if (!HEX_PATTERN.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
};

type VerifyDiscordRequestParams = {
  publicKeyHex: string;
  signatureHex: string | null;
  timestamp: string | null;
  body: string;
};

/**
 * Discord Interactions の署名（Ed25519）を検証する。
 * 署名対象は「タイムスタンプ + リクエストボディ」。
 * 検証に失敗した場合・ヘッダー欠落・形式不正はすべて false を返す。
 */
export const verifyDiscordRequest = async ({
  publicKeyHex,
  signatureHex,
  timestamp,
  body,
}: VerifyDiscordRequestParams): Promise<boolean> => {
  if (isNil(signatureHex) || isNil(timestamp)) return false;
  const publicKey = hexToBytes(publicKeyHex);
  const signature = hexToBytes(signatureHex);
  if (isNil(publicKey) || isNil(signature)) return false;

  try {
    const key = await crypto.subtle.importKey(
      'raw',
      publicKey,
      { name: 'Ed25519' },
      false,
      ['verify'],
    );
    return await crypto.subtle.verify(
      { name: 'Ed25519' },
      key,
      signature,
      new TextEncoder().encode(timestamp + body),
    );
  } catch {
    // 鍵長不正などで importKey が失敗した場合も「検証失敗」として扱う
    return false;
  }
};
