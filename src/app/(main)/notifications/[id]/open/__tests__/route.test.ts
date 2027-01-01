import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { err, ok } from '@/types/result';

const { getCurrentUserId, findNotification, markNotificationRead, log } =
  vi.hoisted(() => ({
    getCurrentUserId: vi.fn(),
    findNotification: vi.fn(),
    markNotificationRead: vi.fn(),
    log: vi.fn(),
  }));
vi.mock('../../../adapter', () => ({ findNotification, markNotificationRead }));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    error: (strings: TemplateStringsArray, ...values: unknown[]) =>
      log(String.raw({ raw: strings }, ...values)),
  }),
}));

const ID = '0b9f2a52-6c0e-4c53-9f0e-0a7c2d1b3e4f';
const NOTIFICATION = {
  notification_id: ID,
  type: 'DATE_CONFIRMED',
  is_read: false,
  created_at: '2027-01-01T03:00:00+00:00',
  feedback_status: null,
  organizer_message: null,
  left_session_name: null,
  left_session_link_id: null,
  actor: null,
  session: {
    game_session_id: 'session-1',
    session_name: '深海卓',
    schedule_phase: 'CONFIRMED',
    schedule_blocks: [],
    scenario: null,
  },
  feedback: null,
  comment: null,
};

const open = async (id = ID) => {
  const response = await GET(new Request(`https://app.example.test/`), {
    params: Promise.resolve({ id }),
  });
  expect(response.status).toBe(303);
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  return response.headers.get('Location');
};

describe('OS の通知を押したときに開く先', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue(ok('viewer'));
    findNotification.mockResolvedValue(ok(NOTIFICATION));
    markNotificationRead.mockResolvedValue(ok(undefined));
  });

  it('通知を既読にして、通知の画面の行と同じ先へ移す', async () => {
    expect(await open()).toBe('/sessions/session-1');
    expect(markNotificationRead).toHaveBeenCalledExactlyOnceWith('viewer', ID);
  });

  it('通知の ID の形でなければ、何も読まずに通知の画面へ移す', async () => {
    expect(await open('x')).toBe('/notifications');
    expect(getCurrentUserId).not.toHaveBeenCalled();
  });

  it(
    '利用者を確認できなければ、通知を読まず、既読にもせずに通知の画面へ移す',
    { meta: { commonEvidence: ['notification-open-unverified'] } },
    async () => {
      for (const reason of ['unauthenticated', 'unregistered', 'unavailable']) {
        getCurrentUserId.mockResolvedValue(err({ reason, message: '' }));
        expect(await open(), reason).toBe('/notifications');
      }
      expect(findNotification).not.toHaveBeenCalled();
      expect(markNotificationRead).not.toHaveBeenCalled();
    },
  );

  it('本人あての通知に無ければ、既読にせずに通知の画面へ移す', async () => {
    findNotification.mockResolvedValue(ok(null));
    expect(await open()).toBe('/notifications');
    expect(markNotificationRead).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it(
    '通知を読めなければ、既読にせずに原因をログに残し、通知の画面へ移す',
    { meta: { commonEvidence: ['notification-open-load-failure'] } },
    async () => {
      findNotification.mockResolvedValue(err(new Error('db down')));
      expect(await open()).toBe('/notifications');
      expect(markNotificationRead).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining('db down'),
      );
    },
  );

  it(
    '既読にできなくても、移る先は開き、原因をログに残す',
    { meta: { commonEvidence: ['notification-open-mark-failure'] } },
    async () => {
      markNotificationRead.mockResolvedValue(err(new Error('db down')));
      expect(await open()).toBe('/sessions/session-1');
      expect(log).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining('db down'),
      );
    },
  );
});
