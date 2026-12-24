import { cleanup, screen, within } from '@testing-library/react';
import { vi } from 'vitest';

import { renderRoute } from './renderRoute';
import { createScheduleDb } from './scheduleDb';

import SubmitPage from '@/app/(main)/sessions/[id]/schedule/availability/page';
import ConfirmPage from '@/app/(main)/sessions/[id]/schedule/confirm/page';
import SessionsErrorPage from '@/app/(main)/sessions/error';
import { getPageViewerId } from '@/lib/pageViewerId';
import { createDbClient } from '@/lib/supabase/server';

import type { Tables } from '@/db/types';
import type { TableName } from './scheduleDb';

// 詳細へ戻る先を組み立てるため、モックの ID ではなく正しい形の ID を使う
export const sessionId = '01JSXSXN000000000000000001';

/** 主催者。session_participants には行が無い */
export const HOST = 'id-あき';
/** 主催者でない GM */
export const GM = 'id-げん';
export const PLAYER = 'id-みな';
export const SPECTATOR = 'id-かい';
export const WITHDRAWN = 'id-はる';
export const PENDING = 'id-そら';

// 日本時間では11月26日になったばかりの時刻
const SUBMITTED_AT = '2026-11-25T15:30:00+00:00';

const participants = [
  [GM, 'KEEPER', 'CONFIRMED'],
  [PLAYER, 'PLAYER', 'CONFIRMED'],
  [SPECTATOR, 'SPECTATOR', 'CONFIRMED'],
  [WITHDRAWN, 'PLAYER', 'WITHDRAWN'],
  [PENDING, 'PLAYER', 'PENDING'],
] as const satisfies [
  string,
  Tables<'session_participants'>['participant_type'],
  Tables<'session_participants'>['participant_status'],
][];

const everyone = [GM, PLAYER, SPECTATOR];

/** 日本時間の壁時計（例: `12-07T19:00`）で書いた開始と終了 */
type Slot = readonly [start: string, end: string];
export const toUtc = (wallClock: string) =>
  new Date(`2026-${wallClock}+09:00`).toISOString();

/** 提出されたスケジュール。だれが・いつからいつまで参加できるか */
type Submission = readonly [userId: string, ...slot: Slot];

/** 主催者と確定した参加者の全員が、同じ時間帯を提出した状態 */
export const submittedByAll = (...slots: readonly Slot[]): Submission[] =>
  slots.flatMap((slot) =>
    [HOST, ...everyone].map((userId): Submission => [userId, ...slot]),
  );

type OpenOptions = {
  viewerId?: string | null;
  /** 確定した参加者のうち、いることにする人 */
  members?: readonly string[];
  submissions?: readonly Submission[];
  confirmed?: readonly Slot[];
  minPlaytime?: number | null;
  phase?: Tables<'game_sessions'>['session_phase'];
  schedulePhase?: Tables<'game_sessions'>['schedule_phase'];
  failing?: readonly TableName[];
};

const createDb = ({
  members = everyone,
  submissions = [],
  confirmed = [],
  minPlaytime = 180,
  phase = 'PREPARATION',
  schedulePhase = 'ADJUSTING',
  failing = [],
}: OpenOptions) => {
  const timestamps = { created_at: SUBMITTED_AT, updated_at: SUBMITTED_AT };
  return createScheduleDb(
    {
      game_sessions: [
        {
          game_session_id: sessionId,
          session_name: '深海卓 第2回',
          created_by_id: HOST,
          keeper_id: GM,
          session_phase: phase,
          schedule_phase: schedulePhase,
          scenario: { min_playtime: minPlaytime },
        },
      ],
      session_participants: participants
        .filter(
          ([userId, , status]) =>
            status !== 'CONFIRMED' || members.includes(userId),
        )
        .map(([user_id, participant_type, participant_status]) => ({
          session_id: sessionId,
          user_id,
          participant_type,
          participant_status,
        })),
      session_availability_time_blocks: submissions.map(
        ([user_id, start, end], index) => ({
          availability_time_block_id: `submission-${index}`,
          session_id: sessionId,
          user_id,
          start_at: toUtc(start),
          end_at: toUtc(end),
          ...timestamps,
        }),
      ),
      game_schedule_time_blocks: confirmed.map(([start, end], index) => ({
        game_schedule_time_block_id: `confirmed-${index}`,
        session_id: sessionId,
        start_at: toUtc(start),
        end_at: toUtc(end),
        block_order: index + 1,
        created_by: HOST,
        ...timestamps,
      })),
      users: [HOST, ...participants.map(([userId]) => userId)].map(
        (user_id) => ({ user_id, user_name: user_id.slice(3), image: null }),
      ),
    },
    failing,
  );
};

const pages = { submit: SubmitPage, confirm: ConfirmPage };

/** 提出画面か確定画面を、DB の行だけを差し替えて開く。もう一度呼ぶと開き直す。 */
export const openSchedulePage = async (
  page: keyof typeof pages,
  options: OpenOptions = {},
) => {
  cleanup();
  const { viewerId = HOST } = options;
  vi.mocked(getPageViewerId).mockResolvedValue(viewerId);
  vi.mocked(createDbClient).mockResolvedValue(
    createDb(options) as unknown as Awaited<ReturnType<typeof createDbClient>>,
  );
  return renderRoute(
    () => pages[page]({ params: Promise.resolve({ id: sessionId }) }),
    SessionsErrorPage,
  );
};

export const actionBar = () =>
  within(screen.getByRole('region', { name: '選択内容と操作' }));
