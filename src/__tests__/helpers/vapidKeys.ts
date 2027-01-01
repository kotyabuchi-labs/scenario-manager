import { createECDH } from 'node:crypto';

const keyPair = createECDH('prime256v1');
const publicKey = keyPair.generateKeys('base64url');

/** テストの間だけ使う、プッシュ通知の送り主の鍵。本物の公開鍵と対になる秘密鍵は Bot の secret にしか無い */
export const testVapidKeys = {
  publicKey,
  privateKey: keyPair.getPrivateKey('base64url'),
};
