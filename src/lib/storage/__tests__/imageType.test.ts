import { describe, expect, it } from 'vitest';

import { detectImageType } from '../imageType';

const RIFF = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0];

describe('先頭バイトによる画像の形式の判定', () => {
  it.each([
    ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
    ['image/jpeg', [0xff, 0xd8, 0xff, 0xe0]],
    ['image/webp', [...RIFF, 0x57, 0x45, 0x42, 0x50]],
    ['image/gif', [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]],
    ['image/gif', [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]],
  ] as const)('%s を判定する', (type, bytes) => {
    expect(detectImageType(new Uint8Array(bytes))).toBe(type);
  });

  it.each([
    [
      'RIFFでもWEBPでないもの',
      new Uint8Array([...RIFF, 0x41, 0x56, 0x49, 0x20]),
    ],
    ['GIFの版が違うもの', new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x38, 0x61])],
    ['途中で切れたPNG', new Uint8Array([0x89, 0x50, 0x4e, 0x47])],
    ['文字列', new TextEncoder().encode('<svg></svg>')],
    ['空', new Uint8Array()],
  ])('%s は判定しない', (_label, bytes) => {
    expect(detectImageType(bytes)).toBeNull();
  });
});
