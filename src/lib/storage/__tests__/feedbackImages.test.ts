import { describe, expect, it, vi } from 'vitest';

import { deleteFeedbackImages } from '../feedbackImages';

const { deleteObjects } = vi.hoisted(() => ({ deleteObjects: vi.fn() }));
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({
    env: { FEEDBACK_SCREENSHOTS: { delete: deleteObjects } },
  }),
}));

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
