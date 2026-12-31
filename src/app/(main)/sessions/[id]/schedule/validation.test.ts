import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveAvailabilityTimeBlocksAction } from './availability/actions';
import { confirmScheduleTimeBlocksAction } from './confirm/actions';

import { createScheduleDb } from '@/__tests__/helpers/scheduleDb';
import { getCurrentUserId } from '@/lib/currentUser';
import { createDbClient } from '@/lib/supabase/server';
import { ok } from '@/types/result';

import type { TableName } from '@/__tests__/helpers/scheduleDb';
import type { AvailabilityTimeBlockInput } from './availability/interface';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));

const SESSION_ID = '01JSXSXN000000000000000001';
const HOST = 'id-host';
const MINUTE = 60_000;
const SAVED_AT = '2026-12-08T03:00:00+00:00';

const rpc = vi.fn();

type Slot = readonly [start: string, end: string];

const block = ([start, end]: Slot): AvailabilityTimeBlockInput => ({
  startAt: `2026-12-${start}:00+09:00`,
  endAt: `2026-12-${end}:00+09:00`,
});

type DbOptions = {
  /** 自分が提出した時間帯 */
  submitted?: readonly Slot[];
  /** ほかの参加者が提出した時間帯 */
  submittedByOthers?: readonly Slot[];
  /** 確定済みの日程 */
  confirmed?: readonly Slot[];
  managerId?: string;
  sessionPhase?: 'PREPARATION' | 'IN_PROGRESS';
  failing?: readonly TableName[];
};

/** 保存済みの時間帯と、読み取りに失敗する表だけを指定した DB の代わり */
const toRow = (slot: Slot) => ({
  session_id: SESSION_ID,
  // DB は UTC の +00:00 の形で返す
  start_at: new Date(block(slot).startAt).toISOString().replace('Z', '+00:00'),
  end_at: new Date(block(slot).endAt).toISOString().replace('Z', '+00:00'),
  updated_at: SAVED_AT,
});

const createDb = ({
  submitted = [],
  submittedByOthers = [],
  confirmed = [],
  managerId = HOST,
  sessionPhase = 'PREPARATION',
  failing = [],
}: DbOptions = {}) => {
  return {
    ...createScheduleDb(
      {
        game_sessions: [
          {
            game_session_id: SESSION_ID,
            created_by_id: HOST,
            manager_ids: [managerId],
            session_phase: sessionPhase,
            schedule_phase: 'ADJUSTING',
          },
        ],
        session_availability_time_blocks: [
          ...submitted.map((slot) => ({ ...toRow(slot), user_id: HOST })),
          ...submittedByOthers.map((slot) => ({
            ...toRow(slot),
            user_id: 'id-player',
          })),
        ],
        game_schedule_time_blocks: confirmed.map(toRow),
      },
      failing,
    ),
    rpc,
  } as unknown as Awaited<ReturnType<typeof createDbClient>>;
};

/** 画面を開いたときの保存日時。mockDb で、いまの DB に合わせる */
const opened: Record<'submit' | 'confirm', string | null> = {
  submit: null,
  confirm: null,
};

const mockDb = (options: DbOptions = {}) => {
  opened.submit = options.submitted ? SAVED_AT : null;
  opened.confirm = options.confirmed ? SAVED_AT : null;
  return vi.mocked(createDbClient).mockResolvedValue(createDb(options));
};

const operations = {
  submit: (timeBlocks: AvailabilityTimeBlockInput[]) =>
    saveAvailabilityTimeBlocksAction(SESSION_ID, {
      timeBlocks,
      lastSavedAt: opened.submit,
    }),
  confirm: (timeBlocks: AvailabilityTimeBlockInput[]) =>
    confirmScheduleTimeBlocksAction(SESSION_ID, {
      timeBlocks,
      lastSavedAt: opened.confirm,
    }),
};
const both = Object.values(operations);

const expectRejected = async (
  operate: (typeof operations)[keyof typeof operations],
  timeBlocks: AvailabilityTimeBlockInput[],
  message: string,
) => {
  expect(await operate(timeBlocks)).toEqual({
    success: false,
    error: { message },
  });
  expect(rpc).not.toHaveBeenCalled();
};

const expectSaved = async (
  operate: (typeof operations)[keyof typeof operations],
  timeBlocks: AvailabilityTimeBlockInput[],
) => {
  rpc.mockClear();
  expect(await operate(timeBlocks)).toMatchObject({ success: true });
  expect(rpc).toHaveBeenCalledOnce();
};

/** 1時間ずつ、間を空けずに並べる */
const consecutive = (count: number): AvailabilityTimeBlockInput[] => {
  const first = Date.parse('2026-12-12T00:00+09:00');
  return Array.from({ length: count }, (_, index) => ({
    startAt: new Date(first + index * 60 * MINUTE).toISOString(),
    endAt: new Date(first + (index + 1) * 60 * MINUTE).toISOString(),
  }));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-10T12:10+09:00'));
  vi.mocked(getCurrentUserId).mockResolvedValue(ok(HOST));
  rpc.mockResolvedValue({ data: [], error: null });
  mockDb();
  return () => {
    vi.useRealTimers();
    vi.resetAllMocks();
  };
});

describe('スケジュールの提出と日程の確定で受け付けない時間帯', () => {
  it(
    'タイムゾーン付きの日時でない開始・終了を拒否する',
    { meta: { criteria: ['sessions.schedule.validation.datetime-format'] } },
    async () => {
      const valid = block(['12T19:00', '12T22:00']);
      for (const operate of both) {
        for (const invalid of ['2026-12-12T19:00:00', '2026-12-12', '']) {
          await expectRejected(
            operate,
            [{ ...valid, startAt: invalid }],
            '開始日時が不正です',
          );
          await expectRejected(
            operate,
            [{ ...valid, endAt: invalid }],
            '終了日時が不正です',
          );
        }
        await expectSaved(operate, [valid]);
        rpc.mockClear();
      }
    },
  );

  it(
    '開始が終了と同じか後の時間帯を拒否する',
    { meta: { criteria: ['sessions.schedule.validation.start-before-end'] } },
    async () => {
      for (const operate of both) {
        for (const slot of [
          ['12T19:00', '12T19:00'],
          ['12T19:30', '12T19:00'],
        ] as const) {
          await expectRejected(
            operate,
            [block(slot)],
            '開始日時は終了日時より前である必要があります',
          );
        }
      }
    },
  );

  it(
    '開始か終了が30分単位でない時間帯を拒否する',
    { meta: { criteria: ['sessions.schedule.validation.thirty-minute'] } },
    async () => {
      for (const operate of both) {
        for (const slot of [
          ['12T19:10', '12T22:00'],
          ['12T19:00', '12T22:15'],
        ] as const) {
          await expectRejected(
            operate,
            [block(slot)],
            '日時は30分単位で指定してください',
          );
        }
      }
    },
  );

  it(
    '開始が今より前の時間帯を新しく加えたら拒否する',
    { meta: { criteria: ['sessions.schedule.validation.past-rejected'] } },
    async () => {
      // 保存済みの時間帯と開始だけ・終了だけが同じでも、新しい時間帯として扱う
      mockDb({
        submitted: [['10T10:00', '10T13:00']],
        confirmed: [['10T10:00', '10T13:00']],
      });
      for (const operate of both) {
        for (const slot of [
          ['10T12:00', '10T15:00'],
          ['10T10:00', '10T15:00'],
          ['10T11:00', '10T13:00'],
          ['09T19:00', '09T22:00'],
        ] as const) {
          await expectRejected(
            operate,
            [block(slot), block(['12T19:00', '12T22:00'])],
            '過ぎた時間帯は追加できません',
          );
        }
        await expectSaved(operate, [block(['10T12:30', '10T15:00'])]);
        rpc.mockClear();
      }

      // 自分の提出と確定済みの日程は、もう一方やほかの人の時間帯では保存済みと扱わない
      const past: Slot = ['09T19:00', '09T22:00'];
      mockDb({ submittedByOthers: [past], confirmed: [past] });
      await expectRejected(
        operations.submit,
        [block(past)],
        '過ぎた時間帯は追加できません',
      );
      mockDb({ submitted: [past], submittedByOthers: [past] });
      await expectRejected(
        operations.confirm,
        [block(past)],
        '過ぎた時間帯は追加できません',
      );
    },
  );

  it(
    '保存済みの時間帯は、過ぎたあとも残したまま保存し直せる',
    { meta: { criteria: ['sessions.schedule.validation.past-kept'] } },
    async () => {
      mockDb({
        submitted: [['09T19:00', '09T22:00']],
        confirmed: [['09T19:00', '09T22:00']],
      });
      for (const operate of both) {
        await expectSaved(operate, [
          block(['09T19:00', '09T22:00']),
          block(['12T19:00', '12T22:00']),
        ]);
      }
    },
  );

  it('残していた過ぎた時間帯が、ほかの画面で外されていたら、開き直しを案内する', async () => {
    const past: Slot = ['09T19:00', '09T22:00'];
    const later: Slot = ['12T19:00', '12T22:00'];
    for (const operate of both) {
      mockDb({ submitted: [later], confirmed: [later] });
      opened.submit = opened.confirm = '2026-12-07T03:00:00+00:00';
      await expectRejected(
        operate,
        [block(past), block(later)],
        'ほかの画面で先に保存されています。ページを開き直して、最新の内容を確かめてください',
      );
    }
  });

  it(
    'スケジュールは100件まで受け付け、101件は拒否する',
    { meta: { criteria: ['sessions.schedule.validation.submit-max'] } },
    async () => {
      await expectRejected(
        operations.submit,
        consecutive(101),
        'スケジュールは100件以内にしてください',
      );
      await expectSaved(operations.submit, consecutive(100));
    },
  );

  it(
    '日程は1件以上20件までを受け付け、0件と21件は拒否する',
    { meta: { criteria: ['sessions.schedule.validation.confirm-count'] } },
    async () => {
      await expectRejected(
        operations.confirm,
        [],
        '最低1つの日程を選択してください',
      );
      await expectRejected(
        operations.confirm,
        consecutive(21),
        '確定日程は20件以内にしてください',
      );
      await expectSaved(operations.confirm, consecutive(20));
      await expectSaved(operations.confirm, consecutive(1));
    },
  );

  it(
    '重なる時間帯を含む提出と確定は拒否し、接するだけなら受け付ける',
    {
      meta: {
        criteria: [
          'sessions.schedule.validation.submit-overlap',
          'sessions.schedule.validation.confirm-overlap',
        ],
      },
    },
    async () => {
      for (const [operate, message] of [
        [operations.submit, 'スケジュール同士が重複しています'],
        [operations.confirm, '確定日程同士が重複しています'],
      ] as const) {
        const first = block(['12T19:00', '12T22:00']);
        for (const overlapping of [
          ['12T21:30', '12T23:00'],
          ['12T19:00', '12T22:00'],
          ['12T20:00', '12T21:00'],
        ] as const) {
          await expectRejected(operate, [block(overlapping), first], message);
        }
        await expectSaved(operate, [block(['12T22:00', '12T23:00']), first]);
        rpc.mockClear();
      }
    },
  );
});

describe('DB の失敗の伝え方', () => {
  it(
    'スケジュールの保存で DB の読み書きに失敗したら、内部の文を出さず再試行を促す',
    { meta: { criteria: ['sessions.schedule.error.submit-db-message'] } },
    async () => {
      const timeBlocks = [block(['12T19:00', '12T22:00'])];
      // 画面はこの理由の前に「スケジュールを保存できませんでした。」を付ける
      const failure = {
        success: false,
        error: { message: '時間を置いて再試行してください' },
      };

      for (const table of [
        'game_sessions',
        'session_participants',
        'session_availability_time_blocks',
      ] as const) {
        mockDb({ failing: [table] });
        expect(await operations.submit(timeBlocks)).toEqual(failure);
      }
      expect(rpc).not.toHaveBeenCalled();

      mockDb();
      rpc.mockResolvedValue({
        data: null,
        error: { message: 'duplicate key value violates unique constraint' },
      });
      expect(await operations.submit(timeBlocks)).toEqual(failure);
    },
  );

  it(
    '日程の確定で DB の読み書きに失敗したら、内部の文を出さず再試行を促す',
    { meta: { criteria: ['sessions.schedule.error.confirm-failure-message'] } },
    async () => {
      const past: Slot = ['09T19:00', '09T22:00'];
      const failure = {
        success: false,
        error: {
          message: '日程を保存できませんでした。時間を置いて再試行してください',
        },
      };

      // 過ぎた時間帯を残すときだけ、保存済みの日程を読む
      mockDb({ confirmed: [past], failing: ['game_schedule_time_blocks'] });
      expect(await operations.confirm([block(past)])).toEqual(failure);
      expect(rpc).not.toHaveBeenCalled();

      mockDb();
      rpc.mockResolvedValue({
        data: null,
        error: { message: 'duplicate key value violates unique constraint' },
      });
      expect(
        await operations.confirm([block(['12T19:00', '12T22:00'])]),
      ).toEqual(failure);
    },
  );
});

describe('日程の確定の問い合わせ', () => {
  const timeBlocks = [block(['12T19:00', '12T22:00'])];

  it('これからの日程だけなら、保存の前に DB を読まない', async () => {
    mockDb({ failing: ['game_sessions', 'game_schedule_time_blocks'] });
    await expectSaved(operations.confirm, timeBlocks);
  });

  it('権限と状態の拒否は、保存の関数のエラーコードから理由を選ぶ', async () => {
    for (const [code, message] of [
      ['42501', 'この操作を行う権限がありません'],
      ['22023', '準備中フェーズでのみ日程を確定できます'],
    ] as const) {
      rpc.mockResolvedValue({
        data: null,
        error: { code, message: 'internal detail' },
      });
      expect(await operations.confirm(timeBlocks)).toEqual({
        success: false,
        error: { message },
      });
    }
  });

  it('過ぎた時間帯を加えていても、権限と状態の理由を先に出す', async () => {
    const past = [block(['09T19:00', '09T22:00'])];
    mockDb({ managerId: 'id-player', sessionPhase: 'IN_PROGRESS' });
    await expectRejected(
      operations.confirm,
      past,
      'この操作を行う権限がありません',
    );
    mockDb({ sessionPhase: 'IN_PROGRESS' });
    await expectRejected(
      operations.confirm,
      past,
      '準備中フェーズでのみ日程を確定できます',
    );
  });
});
