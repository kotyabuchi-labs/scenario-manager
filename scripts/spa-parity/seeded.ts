/** seed.ts が入れるデータのうち、撮る画面から指すもの。 */

const PREFIXES = {
  USER: '01VSR',
  SYSTEM: '01SYS',
  TAG: '01TAG',
  SCENARIO: '01SCN',
  SESSION: '01SES',
  BLOCK: '01BLK',
  REVIEW: '01REV',
  FEEDBACK: '01FBK',
} as const;

/** 何番目かだけで決まる、ULID の形の ID */
export const seedId = (kind: keyof typeof PREFIXES, index: number) =>
  `${PREFIXES[kind]}${String(index).padStart(21, '0')}`;

/** 見る人。member は 0番目の利用者、moderator は運営 */
export const VIEWERS = { member: 0, moderator: 11 } as const;

export const userEmail = (index: number) => `parity${index}@example.com`;
export const MEMBER_PASSWORD = 'parity-password-1';
