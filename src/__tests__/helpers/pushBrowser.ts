import {
  createDecipheriv,
  createECDH,
  hkdfSync,
  randomBytes,
} from 'node:crypto';

/** aes128gcm の先頭: salt(16)・レコードの大きさ(4)・鍵の長さ(1)・送り手の公開鍵(65) */
const SALT_LENGTH = 16;
const KEY_LENGTH_AT = 20;
const SENDER_KEY_AT = 21;
const TAG_LENGTH = 16;

/**
 * プッシュ通知を受け取るブラウザの代わり。届け先の鍵を作り、届いた本文を復号する（RFC 8291・RFC 8188）。
 * 暗号化に使うライブラリとは別に組み立て、ブラウザが読める形で届いたことを確かめる
 */
export const createPushBrowser = () => {
  const keyPair = createECDH('prime256v1');
  const publicKey = keyPair.generateKeys();
  const auth = randomBytes(16);
  const derive = (
    secret: Uint8Array,
    salt: Uint8Array,
    info: string | Uint8Array,
    length: number,
  ) => Buffer.from(hkdfSync('sha256', secret, salt, info, length));

  return {
    keys: {
      p256dh: publicKey.toString('base64url'),
      auth: auth.toString('base64url'),
    },
    decrypt: (body: Uint8Array): unknown => {
      const received = Buffer.from(body);
      const salt = received.subarray(0, SALT_LENGTH);
      const contentAt = SENDER_KEY_AT + received.readUInt8(KEY_LENGTH_AT);
      const senderKey = received.subarray(SENDER_KEY_AT, contentAt);
      const secret = derive(
        keyPair.computeSecret(senderKey),
        auth,
        Buffer.concat([Buffer.from('WebPush: info\0'), publicKey, senderKey]),
        32,
      );
      const decipher = createDecipheriv(
        'aes-128-gcm',
        derive(secret, salt, 'Content-Encoding: aes128gcm\0', 16),
        derive(secret, salt, 'Content-Encoding: nonce\0', 12),
      );
      decipher.setAuthTag(received.subarray(-TAG_LENGTH));
      const padded = Buffer.concat([
        decipher.update(received.subarray(contentAt, -TAG_LENGTH)),
        decipher.final(),
      ]);
      // 末尾の区切り（0x02）と詰め物（0x00）を除く
      const text = padded.subarray(0, padded.lastIndexOf(2)).toString('utf8');
      return JSON.parse(text);
    },
  };
};
