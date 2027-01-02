import { beforeEach, describe, expect, it, vi } from 'vitest';

import { approveApplicationAction, rejectApplicationAction } from '../actions';

import { ok } from '@/types/result';

const dependencies = vi.hoisted(() => ({
  getCurrentUserId: vi.fn(),
  isSessionManager: vi.fn(),
  approveApplication: vi.fn(),
  rejectApplication: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/app/(main)/sessions/revalidateSession', () => ({
  revalidateSession: vi.fn(),
}));
vi.mock('@/lib/currentUser', () => ({
  getCurrentUserId: dependencies.getCurrentUserId,
}));
vi.mock('../../../participantAdapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../participantAdapter')>()),
  isSessionManager: dependencies.isSessionManager,
  approveApplication: dependencies.approveApplication,
  rejectApplication: dependencies.rejectApplication,
}));

const SESSION_ID = '01K00000000000000000000001';
const APPLICANT_ID = '01J00000000000000000000001';

describe('approveApplicationActionのIDと権限の検証', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dependencies.getCurrentUserId.mockResolvedValue(
      ok('01J00000000000000000000009'),
    );
    dependencies.isSessionManager.mockResolvedValue(true);
    dependencies.approveApplication.mockResolvedValue({
      success: true,
      data: undefined,
    });
  });

  it.each([
    ['セッション', 'not-a-ulid', APPLICANT_ID, '無効なセッションIDです'],
    ['申請者', SESSION_ID, 'not-a-ulid', '無効な利用者IDです'],
  ])('形の正しくない%sのIDを、認証と更新の前に拒否する', async (_, sessionId, applicantId, message) => {
    await expect(
      approveApplicationAction(sessionId, applicantId, 'PLAYER'),
    ).resolves.toMatchObject({ success: false, error: { message } });
    expect(dependencies.getCurrentUserId).not.toHaveBeenCalled();
    expect(dependencies.approveApplication).not.toHaveBeenCalled();
  });

  it('主催者でない人の承認は、送り直しでも受け付けない', async () => {
    dependencies.isSessionManager.mockResolvedValue(false);

    await expect(
      approveApplicationAction(SESSION_ID, APPLICANT_ID, 'PLAYER', true),
    ).resolves.toMatchObject({
      success: false,
      error: { message: 'この操作を行う権限がありません' },
    });
    expect(dependencies.approveApplication).not.toHaveBeenCalled();
  });

  it('正しいIDなら承認に進む', async () => {
    await expect(
      approveApplicationAction(SESSION_ID, APPLICANT_ID, 'PLAYER'),
    ).resolves.toMatchObject({ success: true });
    expect(dependencies.approveApplication).toHaveBeenCalledWith(
      SESSION_ID,
      APPLICANT_ID,
      'PLAYER',
    );
  });
});

describe('rejectApplicationActionのIDと権限の検証', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dependencies.getCurrentUserId.mockResolvedValue(
      ok('01J00000000000000000000009'),
    );
    dependencies.isSessionManager.mockResolvedValue(true);
    dependencies.rejectApplication.mockResolvedValue({
      success: true,
      data: undefined,
    });
  });

  it.each([
    ['セッション', 'not-a-ulid', APPLICANT_ID, '無効なセッションIDです'],
    ['申請者', SESSION_ID, 'not-a-ulid', '無効な利用者IDです'],
  ])('形の正しくない%sのIDを、認証と更新の前に拒否する', async (_, sessionId, applicantId, message) => {
    await expect(
      rejectApplicationAction(sessionId, applicantId),
    ).resolves.toMatchObject({ success: false, error: { message } });
    expect(dependencies.getCurrentUserId).not.toHaveBeenCalled();
    expect(dependencies.rejectApplication).not.toHaveBeenCalled();
  });

  it('主催者でない人の拒否は、送り直しでも受け付けない', async () => {
    dependencies.isSessionManager.mockResolvedValue(false);

    await expect(
      rejectApplicationAction(SESSION_ID, APPLICANT_ID, true),
    ).resolves.toMatchObject({
      success: false,
      error: { message: 'この操作を行う権限がありません' },
    });
    expect(dependencies.rejectApplication).not.toHaveBeenCalled();
  });

  it('正しいIDなら拒否の処理に進む', async () => {
    await expect(
      rejectApplicationAction(SESSION_ID, APPLICANT_ID),
    ).resolves.toMatchObject({ success: true });
    expect(dependencies.rejectApplication).toHaveBeenCalledWith(
      SESSION_ID,
      APPLICANT_ID,
    );
  });
});
