import { describe, expect, it, vi } from 'vitest';

import {
  deleteFeedbackImages,
  detectFeedbackImageType,
} from '../feedbackImages';

const { deleteObjects } = vi.hoisted(() => ({ deleteObjects: vi.fn() }));
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({
    env: { FEEDBACK_SCREENSHOTS: { delete: deleteObjects } },
  }),
}));

/** 各形式の先頭バイト（中身はこれだけで足りる） */
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe('先頭バイトによる形式の判定', () => {
  it.each([
    ['image/png', PNG_BYTES],
    ['image/jpeg', JPEG_BYTES],
    ['image/webp', WEBP_BYTES],
  ] as const)('%sの先頭バイトを判定する', (type, bytes) => {
    expect(detectFeedbackImageType(bytes)).toBe(type);
  });

  it.each([
    ['GIF', new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])],
    [
      'RIFFでもWEBPでないもの',
      new Uint8Array([
        0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20,
      ]),
    ],
    ['文字列', new TextEncoder().encode('<svg></svg>')],
    ['空', new Uint8Array()],
  ])('%sは判定しない', (_label, bytes) => {
    expect(detectFeedbackImageType(bytes)).toBeNull();
  });
});

describe('deleteFeedbackImages', () => {
  it('渡したキーを、1回の操作でまとめて消す', async () => {
    expect(await deleteFeedbackImages(['a', 'b'])).toMatchObject({
      success: true,
    });
    expect(deleteObjects).toHaveBeenCalledExactlyOnceWith(['a', 'b']);
  });

  it('保存先が応答しなければ失敗を返す', async () => {
    deleteObjects.mockRejectedValueOnce(new Error('R2 unavailable'));

    expect(await deleteFeedbackImages(['a'])).toMatchObject({ success: false });
  });
});
