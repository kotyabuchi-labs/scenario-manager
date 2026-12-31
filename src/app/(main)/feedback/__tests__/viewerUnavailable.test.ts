import { beforeEach, expect, it, vi } from 'vitest';

import {
  deleteFeedbackAction,
  deleteFeedbackAsModeratorAction,
  updateStatusAction,
} from '../actions';
import {
  deleteFeedback,
  deleteFeedbackAsModerator,
  updateFeedbackStatus,
} from '../adapter';

import { err } from '@/types/result';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock(
  '@/lib/currentUser',
  () => import('@/__tests__/helpers/unavailableViewer'),
);
vi.mock('../adapter', () => ({
  deleteFeedback: vi.fn(),
  deleteFeedbackAsModerator: vi.fn(),
  updateFeedbackStatus: vi.fn(),
}));

const FEEDBACK_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const UNAVAILABLE = err({
  reason: 'unavailable',
  message: '利用者を確認できませんでした。時間をおいて再度お試しください',
});

beforeEach(() => {
  vi.clearAllMocks();
});

it('障害で利用者を確認できなければ、ログインを求めず、状態の変更も削除もしない', async () => {
  expect(await updateStatusAction(FEEDBACK_ID, 'DONE')).toEqual(
    err({ reason: 'unavailable', message: '管理者設定を保存できませんでした' }),
  );
  expect(await deleteFeedbackAction(FEEDBACK_ID)).toEqual(UNAVAILABLE);
  expect(
    await deleteFeedbackAsModeratorAction(FEEDBACK_ID, '中傷のため'),
  ).toEqual(UNAVAILABLE);
  expect(updateFeedbackStatus).not.toHaveBeenCalled();
  expect(deleteFeedback).not.toHaveBeenCalled();
  expect(deleteFeedbackAsModerator).not.toHaveBeenCalled();
});
