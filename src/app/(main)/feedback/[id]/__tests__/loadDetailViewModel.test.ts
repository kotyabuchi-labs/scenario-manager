import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  mockFeedbackDetail,
  mockFeedbackElement,
} from '../../__mocks__/feedbackDetailMocks';
import { getFeedbackById, getFeedbackModerationInfo } from '../../adapter';
import { getFeedbackAuth } from '../../getFeedbackAuth';
import { getFeedbackDetailViewModel } from '../loadDetailViewModel';

import { err, ok } from '@/types/result';

vi.mock('../../adapter', () => ({
  getFeedbackById: vi.fn(),
  getFeedbackModerationInfo: vi.fn(),
}));
vi.mock('../../getFeedbackAuth', () => ({ getFeedbackAuth: vi.fn() }));

/** 運営だけが DB から読める項目。 */
const MODERATION_INFO = {
  adminNote: '確認済み',
  pageUrl: 'https://example.com/recruitments',
  browserInfo: 'テスト用のブラウザー | 390x844',
};
/** 本体と一緒に取得し、運営にだけ渡す項目。 */
const MODERATOR_ONLY = {
  priority: 'HIGH',
  appVersion: '5e895ce0123456789abcdef0123456789abcdef0',
  element: mockFeedbackElement,
} as const;

const loadAs = async (userId: string, role: 'MEMBER' | 'MODERATOR') => {
  vi.mocked(getFeedbackAuth).mockResolvedValue({
    user: { id: 'auth-user' },
    supabase: {
      rpc: () => ({
        select: () => ({
          maybeSingle: async () => ({ data: { user_id: userId, role } }),
        }),
      }),
    },
  } as unknown as Awaited<ReturnType<typeof getFeedbackAuth>>);
  const viewModel = await getFeedbackDetailViewModel(
    mockFeedbackDetail.feedbackId,
    Promise.resolve({}),
  );
  return viewModel?.feedback;
};

describe('getFeedbackDetailViewModel', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getFeedbackModerationInfo).mockResolvedValue(ok(MODERATION_INFO));
    vi.mocked(getFeedbackById).mockResolvedValue(
      ok({ ...mockFeedbackDetail, ...MODERATOR_ONLY }),
    );
  });

  it('運営には、運営だけが見る項目を渡す', async () => {
    expect(await loadAs('user-admin', 'MODERATOR')).toMatchObject({
      ...MODERATOR_ONLY,
      ...MODERATION_INFO,
    });
    expect(getFeedbackModerationInfo).toHaveBeenCalledExactlyOnceWith(
      mockFeedbackDetail.feedbackId,
    );
  });

  it('運営だけが読む項目を取得できなければ、空として渡さずに失敗する', async () => {
    const error = new Error('取得できません');
    vi.mocked(getFeedbackModerationInfo).mockResolvedValue(err(error));

    await expect(loadAs('user-admin', 'MODERATOR')).rejects.toBe(error);
  });

  it.each([
    ['投稿者', mockFeedbackDetail.userId],
    ['ほかの利用者', 'user-other'],
  ])('%sには、運営だけが見る項目を渡さない', async (_, userId) => {
    expect(await loadAs(userId ?? '', 'MEMBER')).toMatchObject({
      title: mockFeedbackDetail.title,
      adminNote: null,
      priority: null,
      pageUrl: null,
      browserInfo: null,
      appVersion: null,
      element: null,
    });
    expect(getFeedbackModerationInfo).not.toHaveBeenCalled();
  });
});
