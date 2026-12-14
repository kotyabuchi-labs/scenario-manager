import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildScreenshotKey,
  deleteScreenshot,
  detectScreenshotType,
  getScreenshot,
  isScreenshotKey,
  putScreenshot,
  validateScreenshotFile,
} from '../feedbackScreenshots';

const { getCloudflareContext, put, deleteObject, get } = vi.hoisted(() => ({
  getCloudflareContext: vi.fn(),
  put: vi.fn(),
  deleteObject: vi.fn(),
  get: vi.fn(),
}));

vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext }));

const KEY =
  'feedback-screenshots/1735689600000-123e4567-e89b-42d3-a456-426614174000.png';
const FIVE_MB = 5 * 1024 * 1024;

/** 各形式の先頭バイト（中身はこれだけで足りる） */
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe('スクリーンショットの検証とキー生成', () => {
  it.each([
    ['image/png', 'png'],
    ['image/jpeg', 'jpg'],
    ['image/webp', 'webp'],
  ])('%sを許可し、ファイル名と関係なく拡張子を.%sにする', (type, extension) => {
    const file = new File(['image'], 'capture.gif', { type });

    expect(validateScreenshotFile(file)).toEqual({ success: true, data: file });
    const key = buildScreenshotKey(file);
    expect(key).toMatch(
      new RegExp(`^feedback-screenshots/\\d+-[0-9a-f-]{36}\\.${extension}$`),
    );
    expect(isScreenshotKey(key)).toBe(true);
  });

  it('拡張子が.pngでもGIFは拒否する', () => {
    const file = new File(['image'], 'capture.png', { type: 'image/gif' });

    expect(validateScreenshotFile(file)).toEqual({
      success: false,
      error: new Error('スクリーンショットはPNG、JPEG、WebP形式にしてください'),
    });
  });

  it('5MBちょうどは許可し、1バイトでも大きければ拒否する', () => {
    const options = { type: 'image/png' };
    const allowed = new File([new Uint8Array(FIVE_MB)], 'capture.png', options);
    const oversized = new File([allowed, 'x'], 'capture.png', options);

    expect(validateScreenshotFile(allowed).success).toBe(true);
    expect(validateScreenshotFile(oversized)).toEqual({
      success: false,
      error: new Error('スクリーンショットは5MB以下にしてください'),
    });
  });

  it.each([
    KEY.replace('feedback-screenshots/', 'scenarios/'),
    'feedback-screenshots/../x.png',
    KEY.replace('.png', '.gif'),
    'feedback-screenshots/1735689600000-invalid.png',
  ])('不正なキー %s を拒否する', (key) => {
    expect(isScreenshotKey(key)).toBe(false);
  });
});

describe('先頭バイトによる形式の判定', () => {
  it.each([
    ['image/png', PNG_BYTES],
    ['image/jpeg', JPEG_BYTES],
    ['image/webp', WEBP_BYTES],
  ] as const)('%sの先頭バイトを判定する', (type, bytes) => {
    expect(detectScreenshotType(bytes)).toBe(type);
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
    expect(detectScreenshotType(bytes)).toBeNull();
  });
});

describe('スクリーンショットのR2操作', () => {
  const file = new File([WEBP_BYTES], 'capture.png', { type: 'image/webp' });

  beforeEach(() => {
    vi.resetAllMocks();
    getCloudflareContext.mockReturnValue({
      env: { FEEDBACK_SCREENSHOTS: { put, delete: deleteObject, get } },
    });
  });

  it.each([
    ['保存', () => putScreenshot(file)],
    ['削除', () => deleteScreenshot(KEY)],
    ['取得', () => getScreenshot(KEY)],
  ])('バケットが無ければ%sはエラーを返す', async (_operation, run) => {
    getCloudflareContext.mockReturnValue({ env: {} });

    expect(await run()).toEqual({
      success: false,
      error: new Error('ストレージが設定されていません'),
    });
  });

  it('形式が不正ならR2に接続せずエラーを返す', async () => {
    const invalid = new File(['image'], 'capture.gif', { type: 'image/gif' });

    expect((await putScreenshot(invalid)).success).toBe(false);
    expect(getCloudflareContext).not.toHaveBeenCalled();
  });

  it.each([
    [
      '中身が画像でない',
      new File(['<svg></svg>'], 'capture.png', { type: 'image/png' }),
    ],
    [
      '中身はPNGなのにJPEGと申告',
      new File([PNG_BYTES], 'capture.jpg', { type: 'image/jpeg' }),
    ],
  ])('%sファイルは保存しない', async (_label, mismatched) => {
    expect(await putScreenshot(mismatched)).toEqual({
      success: false,
      error: new Error('スクリーンショットはPNG、JPEG、WebP形式にしてください'),
    });
    expect(put).not.toHaveBeenCalled();
  });

  it('R2に本文とMIMEタイプを保存し、保存したキーを返す', async () => {
    const result = await putScreenshot(file);

    expect(result).toEqual({
      success: true,
      data: expect.stringMatching(
        /^feedback-screenshots\/\d+-[0-9a-f-]{36}\.webp$/,
      ),
    });
    expect(put).toHaveBeenCalledExactlyOnceWith(
      result.success ? result.data : undefined,
      await file.arrayBuffer(),
      { httpMetadata: { contentType: 'image/webp' } },
    );
  });

  it('指定したスクリーンショットをR2から削除する', async () => {
    expect(await deleteScreenshot(KEY)).toEqual({
      success: true,
      data: undefined,
    });
    expect(deleteObject).toHaveBeenCalledExactlyOnceWith(KEY);
  });

  it('スクリーンショット領域外のキーではR2を削除しない', async () => {
    expect((await deleteScreenshot('scenarios/capture.png')).success).toBe(
      false,
    );
    expect(deleteObject).not.toHaveBeenCalled();
  });
});
