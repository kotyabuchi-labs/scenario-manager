import { expect, it, vi } from 'vitest';

import { mockFeedbackDetail } from '../../__mocks__/feedbackDetailMocks';
import { getFeedbackById } from '../../adapter';
import { getFeedbackViewer } from '../../getFeedbackViewer';
import { getFeedbackDetailViewModel } from '../loadDetailViewModel';

import { err, ok } from '@/types/result';

vi.mock('../../adapter', () => ({ getFeedbackById: vi.fn() }));
vi.mock('../../getFeedbackViewer', () => ({ getFeedbackViewer: vi.fn() }));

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

  vi.mocked(getFeedbackViewer).mockResolvedValue(
    err({ reason: 'unregistered', message: '' }),
  );
  expect(await loadScreenshotUrl()).toBeNull();

  vi.mocked(getFeedbackViewer).mockResolvedValue(
    ok({ userId: 'user-1', isModerator: false }),
  );
  expect(await loadScreenshotUrl()).toBe(SCREENSHOT_URL);
});
