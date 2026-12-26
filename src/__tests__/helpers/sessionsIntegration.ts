import { NextRequest } from 'next/server';

import { ISOLATED_BASE_URL } from '../../../e2e/isolatedRuntime';
import { withScenarioSearchIntegrationFixture } from './integrationFixture';
import { withIntegrationRequest } from './integrationRequest';

import type { RelatedSessionSeed } from '../../../e2e/fixtures/scenarioSearch';
import type { ScenarioSearchIntegrationFixture } from './integrationFixture';

type Actor = keyof ScenarioSearchIntegrationFixture['actors'];
type Participant = RelatedSessionSeed['participants'][number];

/** 参加者の行を短く書く。種類と状態を省くと、参加が確定した PL になる。 */
export const participant = (
  user: Participant['user'],
  type: Participant['type'] = 'PLAYER',
  status: Participant['status'] = 'CONFIRMED',
): Participant => ({ user, type, status });

export const PLAYER = participant('confirmed-player');
export const KEEPER = participant('keeper-only', 'KEEPER');

type FixtureArguments = Parameters<typeof withScenarioSearchIntegrationFixture>;

/** 1つのシナリオに並べたセッションを作り、actor が操作する統合テストとして流す。 */
export const withSessions = (
  context: FixtureArguments[0],
  actor: Actor,
  sessions: readonly RelatedSessionSeed[],
  operation: FixtureArguments[3],
) =>
  withScenarioSearchIntegrationFixture(
    context,
    [{ role: 'operator', actor }],
    [{ name: 'シナリオ', sessions }],
    operation,
  );

/** 日本時間の日時を、DB に保存する UTC の文字列にする。 */
export const jstToUtc = (date: string, time: string) =>
  new Date(`${date}T${time}:00+09:00`).toISOString();

/** 日本時間の1日の中の1枠で、日程が確定したセッションの列。 */
export const confirmedOn = (date: string, from: string, to: string) =>
  ({
    schedule_phase: 'CONFIRMED',
    schedule_date: jstToUtc(date, from),
    scheduleBlocks: [
      { start_at: jstToUtc(date, from), end_at: jstToUtc(date, to) },
    ],
  }) as const;

const HALF_HOUR = 30 * 60_000;

/** 今から数えて何枠目かで決めた開始時刻（30分刻み。0 は始まったばかり）から30分ずつの、確定した日程。 */
export const confirmedAt = (...slots: readonly [number, ...number[]]) => {
  const current = Math.floor(Date.now() / HALF_HOUR);
  const timeOf = (slot: number) =>
    new Date((current + slot) * HALF_HOUR).toISOString();
  return {
    schedule_phase: 'CONFIRMED',
    schedule_date: timeOf(slots[0]),
    scheduleBlocks: slots.map((slot) => ({
      start_at: timeOf(slot),
      end_at: timeOf(slot + 1),
    })),
  } as const;
};

/** 利用者の cookie で、画面と同じ URL の API を呼ぶ。 */
export const requestAs = (
  { actors, journal }: ScenarioSearchIntegrationFixture,
  actor: Actor,
  GET: (request: NextRequest) => Promise<Response>,
  url: string,
) =>
  withIntegrationRequest(actors[actor], journal.ownerTag, () =>
    GET(new NextRequest(new URL(url, ISOLATED_BASE_URL))),
  );

export type { Actor };
