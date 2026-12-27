import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  approveApplication,
  cancelApplication,
  isSessionManager,
  rejectApplication,
} from '../participantAdapter';

const { createDbClient } = vi.hoisted(() => ({ createDbClient: vi.fn() }));

vi.mock('@/lib/supabase/server', () => ({ createDbClient }));

const SESSION_ID = '01JSXSXN000000000000000001';
const MANAGER_ID = '01JSXSXN000000000000000002';
const APPLICANT_ID = '01JSXSXN000000000000000003';

type DbResponse = { data: unknown; error: { message: string } | null };

/** 問い合わせの順に応答を返す、Supabase クライアントの代わり。 */
const respondInOrder = (...responses: DbResponse[]) => {
  const query = {
    select: () => query,
    update: () => query,
    delete: () => query,
    eq: () => query,
    maybeSingle: async () =>
      responses.shift() ?? {
        data: null,
        error: { message: '想定していない問い合わせ' },
      },
  };
  createDbClient.mockResolvedValue({ from: () => query });
};

const managedSession: DbResponse = {
  data: { manager_ids: [MANAGER_ID] },
  error: null,
};
const reviewableSession: DbResponse = {
  data: {
    session_phase: 'RECRUITING',
    max_participant_count: 3,
    remaining_seat_count: 2,
  },
  error: null,
};
const pendingApplication: DbResponse = {
  data: {
    session_id: SESSION_ID,
    participant_type: 'PLAYER',
    participant_status: 'PENDING',
    application_message: null,
  },
  error: null,
};
const nothingChanged: DbResponse = { data: null, error: null };

beforeEach(() => {
  createDbClient.mockReset();
});

describe('主催者かどうかの確認', () => {
  it('DB のエラーは「主催者ではない」と区別できるように例外にする', async () => {
    respondInOrder({ data: null, error: { message: 'connection reset' } });

    await expect(isSessionManager(SESSION_ID, MANAGER_ID)).rejects.toThrow(
      'セッションの管理者かどうかを確認できませんでした',
    );
  });

  it('セッションが見つからないときは、主催者ではない', async () => {
    respondInOrder(nothingChanged);

    await expect(isSessionManager(SESSION_ID, MANAGER_ID)).resolves.toBe(false);
  });
});

describe('確認のあとに申請の状態が変わったとき', () => {
  it('承認は、処理済みのエラーになる', async () => {
    respondInOrder(
      managedSession,
      reviewableSession,
      pendingApplication,
      nothingChanged,
    );

    await expect(
      approveApplication(SESSION_ID, APPLICANT_ID, 'PLAYER', MANAGER_ID),
    ).resolves.toMatchObject({
      success: false,
      error: { message: 'この申請は既に処理済みです' },
    });
  });

  it('拒否は、処理済みのエラーになる', async () => {
    respondInOrder(
      managedSession,
      reviewableSession,
      pendingApplication,
      nothingChanged,
    );

    await expect(
      rejectApplication(SESSION_ID, APPLICANT_ID, MANAGER_ID),
    ).resolves.toMatchObject({
      success: false,
      error: { message: 'この申請は既に処理済みです' },
    });
  });

  it('取り消しは、処理済みのエラーになる', async () => {
    respondInOrder(pendingApplication, nothingChanged);

    await expect(
      cancelApplication(SESSION_ID, APPLICANT_ID),
    ).resolves.toMatchObject({
      success: false,
      error: { message: 'この申請は既に処理済みです' },
    });
  });
});
