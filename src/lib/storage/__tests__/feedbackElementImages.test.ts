import { beforeEach, describe, expect, it, vi } from 'vitest';

import { putElementImage } from '../feedbackElementImages';

import { imageFile } from '@/__tests__/helpers/feedbackPosts';

const { put } = vi.hoisted(() => ({ put: vi.fn() }));
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({ env: { FEEDBACK_SCREENSHOTS: { put } } }),
}));

const FEEDBACK_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const LIMIT = 500 * 1024;

describe('putElementImage', () => {
  beforeEach(() => vi.resetAllMocks());

  it('投稿のIDから決まるキーに、形式を付けて保存する', async () => {
    const image = imageFile('image/webp', LIMIT);

    expect(await putElementImage(FEEDBACK_ID, image)).toMatchObject({
      success: true,
    });
    expect(put).toHaveBeenCalledExactlyOnceWith(
      `feedback-elements/${FEEDBACK_ID}`,
      await image.arrayBuffer(),
      { httpMetadata: { contentType: 'image/webp' } },
    );
  });

  it.each([
    ['500KBを1バイト超える画像', imageFile('image/png', LIMIT + 1)],
    ['GIF', imageFile('image/gif')],
    ['PNGと偽ったGIF', imageFile('image/gif', 64, 'image/png')],
  ])('%sは保存しない', async (_, image) => {
    expect(await putElementImage(FEEDBACK_ID, image)).toMatchObject({
      success: false,
    });
    expect(put).not.toHaveBeenCalled();
  });

  it('保存先が応答しなければ失敗を返す', async () => {
    put.mockRejectedValueOnce(new Error('R2 unavailable'));

    expect(
      await putElementImage(FEEDBACK_ID, imageFile('image/png')),
    ).toMatchObject({ success: false });
  });
});
