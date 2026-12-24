import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  mockFeedbackDetail,
  mockFeedbackElement,
} from '../../__mocks__/feedbackDetailMocks';
import { getFeedbackById } from '../../adapter';
import { getFeedbackAuth } from '../../getFeedbackAuth';
import { getFeedbackDetailViewModel } from '../loadDetailViewModel';

import { ok } from '@/types/result';

vi.mock('../../adapter', () => ({ getFeedbackById: vi.fn() }));
vi.mock('../../getFeedbackAuth', () => ({ getFeedbackAuth: vi.fn() }));

/** 運営だけが見る項目。 */
const MODERATOR_ONLY = {
  adminNote: '確認済み',
  priority: 'HIGH',
  pageUrl: 'https://example.com/recruitments',
  browserInfo: 'テスト用のブラウザー | 390x844',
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
    vi.mocked(getFeedbackById).mockResolvedValue(
      ok({ ...mockFeedbackDetail, ...MODERATOR_ONLY }),
    );
  });

  it('運営には、運営だけが見る項目を渡す', async () => {
    expect(await loadAs('user-admin', 'MODERATOR')).toMatchObject(
      MODERATOR_ONLY,
    );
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
  });
});
