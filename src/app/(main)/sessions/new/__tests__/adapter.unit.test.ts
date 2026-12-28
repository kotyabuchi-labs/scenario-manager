import { isNil } from 'ramda';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { filledSessionValues } from '../__mocks__/sessionFormMocks';
import { createSession } from '../adapter';
import { sessionFormSchema } from '../schema';

import {
  formatSessionSchedule,
  toSessionSchedule,
} from '@/lib/sessionSchedule';
import { createDbClient } from '@/lib/supabase/server';

import type { SessionFormInput } from '../schema';

vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));

type RpcArgs = {
  p_scheduled_at: string | null;
  p_initial_availability_time_blocks: { startAt: string; endAt: string }[];
};

/** 入力どおりに作成し、DB の関数に渡した日時を返す。 */
const createAndGetArgs = async (
  schedule: Pick<SessionFormInput, 'scheduledAt' | 'scheduleCandidates'>,
) => {
  const rpc = vi.fn(async (_name: string, args: RpcArgs) => ({
    data: [{ scheduled_at: args.p_scheduled_at }],
    error: null,
  }));
  const users = {
    select: () => users,
    eq: () => users,
    maybeSingle: async () => ({ data: { user_id: 'viewer' } }),
  };
  vi.mocked(createDbClient).mockResolvedValue({
    from: () => users,
    rpc,
  } as never);

  const result = await createSession(
    sessionFormSchema.parse({ ...filledSessionValues, ...schedule }),
    'viewer',
  );
  if (!result.success) throw result.error;

  const args = rpc.mock.calls[0]?.[1];
  if (isNil(args)) throw new Error('作成の関数が呼ばれていません');
  return args;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(createDbClient).mockReset();
});

// 本番のサーバーは UTC、開発する人の端末は日本時間で動く。
describe.each([
  'UTC',
  'Asia/Tokyo',
])('セッションの作成で保存する日時（実行環境 %s）', (timeZone) => {
  it('入力した日程を日本時間として保存し、いちばん早い開始を代表にする', async () => {
    vi.stubEnv('TZ', timeZone);

    const args = await createAndGetArgs({
      scheduleCandidates: [
        { from: '2027-01-17T13:00', to: '2027-01-17T18:00' },
        { from: '2027-01-10T20:00', to: '2027-01-11T00:30' },
      ],
    });

    expect(args.p_scheduled_at).toBe('2027-01-10T11:00:00.000Z');
    expect(args.p_initial_availability_time_blocks).toEqual([
      expect.objectContaining({
        startAt: '2027-01-17T04:00:00.000Z',
        endAt: '2027-01-17T09:00:00.000Z',
      }),
      expect.objectContaining({
        startAt: '2027-01-10T11:00:00.000Z',
        endAt: '2027-01-10T15:30:00.000Z',
      }),
    ]);
  });

  it('終了を入れない日程は、開始の30分後を終了にする', async () => {
    vi.stubEnv('TZ', timeZone);

    const args = await createAndGetArgs({
      scheduleCandidates: [{ from: '2027-01-10T23:45', to: '' }],
    });

    expect(args.p_initial_availability_time_blocks).toEqual([
      expect.objectContaining({
        startAt: '2027-01-10T14:45:00.000Z',
        endAt: '2027-01-10T15:15:00.000Z',
      }),
    ]);
  });

  it('保存した日時は、枠でも時差の無い要約でも、入力した時刻で表示される', async () => {
    vi.stubEnv('TZ', timeZone);

    const args = await createAndGetArgs({
      scheduleCandidates: [
        { from: '2027-01-10T20:00', to: '2027-01-10T23:00' },
      ],
    });
    // game_sessions の日時の列は時差を持たず、UTC の日時だけが返る
    const stored = args.p_scheduled_at?.replace(/\.000Z$/, '') ?? null;

    expect(
      toSessionSchedule(args.p_initial_availability_time_blocks, null).map(
        formatSessionSchedule,
      ),
    ).toEqual(['1月10日（日）20:00〜23:00']);
    expect(toSessionSchedule([], stored).map(formatSessionSchedule)).toEqual([
      '1月10日（日）20:00〜',
    ]);
  });

  it('候補が無ければ代表の日時を使い、日程を決めなければ保存しない', async () => {
    vi.stubEnv('TZ', timeZone);

    expect(
      await createAndGetArgs({
        scheduledAt: '2027-01-10T20:00',
        scheduleCandidates: [],
      }),
    ).toMatchObject({
      p_scheduled_at: '2027-01-10T11:00:00.000Z',
      p_initial_availability_time_blocks: [],
    });
    expect(
      await createAndGetArgs({ scheduledAt: null, scheduleCandidates: [] }),
    ).toMatchObject({ p_scheduled_at: null });
  });
});
