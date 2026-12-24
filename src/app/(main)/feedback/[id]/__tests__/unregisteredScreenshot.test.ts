import { expect, it, vi } from 'vitest';

import { mockFeedbackDetail } from '../../__mocks__/feedbackDetailMocks';
import { getFeedbackById } from '../../adapter';
import { getFeedbackDetailViewModel } from '../loadDetailViewModel';

import { ok } from '@/types/result';

const { maybeSingle } = vi.hoisted(() => ({ maybeSingle: vi.fn() }));
vi.mock('../../adapter', () => ({ getFeedbackById: vi.fn() }));
vi.mock('../../getFeedbackAuth', () => ({
  getFeedbackAuth: async () => ({
    user: { id: 'auth-user' },
    supabase: { rpc: () => ({ select: () => ({ maybeSingle }) }) },
  }),
}));

const SCREENSHOT_URL =
  '/api/feedback/screenshots/feedback-screenshots/report.png';

const loadScreenshotUrl = async () => {
  const viewModel = await getFeedbackDetailViewModel(
    mockFeedbackDetail.feedbackId,
    Promise.resolve({}),
  );
  return viewModel?.feedback.screenshotUrl;
};

it('画像の API が断る未登録の人には画像を渡さず、登録を終えると渡す', async () => {
  vi.mocked(getFeedbackById).mockResolvedValue(
    ok({ ...mockFeedbackDetail, screenshotUrl: SCREENSHOT_URL }),
  );

  maybeSingle.mockResolvedValue({ data: null });
  expect(await loadScreenshotUrl()).toBeNull();

  maybeSingle.mockResolvedValue({
    data: { user_id: 'user-1', role: 'MEMBER' },
  });
  expect(await loadScreenshotUrl()).toBe(SCREENSHOT_URL);
});
