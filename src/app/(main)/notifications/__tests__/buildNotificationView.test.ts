import { isNil } from 'ramda';
import { describe, expect, it } from 'vitest';

import { notificationExamples } from '../__mocks__/notificationMocks';
import { buildNotificationView } from '../buildNotificationView';

// 日程が決まった通知の例のセッション（例では必ずある）
const confirmedSession = () => {
  const { session } = notificationExamples.dateConfirmed;
  if (isNil(session)) throw new Error('例にセッションがありません');
  return session;
};

describe('通知の表示の組み立て', () => {
  it('種類の名前を出す', () => {
    expect(
      buildNotificationView(notificationExamples.characterSheetRequested)?.kind,
    ).toBe('キャラシ提出');
  });

  it('セッションの通知でセッションが読めなければ組み立てない', () => {
    expect(
      buildNotificationView({
        ...notificationExamples.applicationApproved,
        session: null,
      }),
    ).toBeNull();
  });

  it('フィードバックの通知でフィードバックが読めなければ組み立てない', () => {
    expect(
      buildNotificationView({
        ...notificationExamples.feedbackComment,
        feedback: null,
      }),
    ).toBeNull();
  });

  it('状態の変更の通知で状態が無ければ組み立てない', () => {
    expect(
      buildNotificationView({
        ...notificationExamples.feedbackStatusChanged,
        feedback_status: null,
      }),
    ).toBeNull();
  });

  it('日程が決まった通知で確定の枠が読めなければ2行目を出さない', () => {
    const session = confirmedSession();
    expect(
      buildNotificationView({
        ...notificationExamples.dateConfirmed,
        session: { ...session, schedule_blocks: [] },
      })?.detail,
    ).toBeNull();
  });

  it('日程が決まったあとに再調整が始まったら、残した遊んだ日を2行目に出さない', () => {
    expect(
      buildNotificationView({
        ...notificationExamples.dateConfirmed,
        session: { ...confirmedSession(), schedule_phase: 'ADJUSTING' },
      })?.detail,
    ).toBeNull();
  });

  it('シナリオが決まった通知で、そのあとシナリオが解除されていれば2行目を出さない', () => {
    expect(
      buildNotificationView({
        ...notificationExamples.scenarioDecided,
        session: { ...confirmedSession(), scenario: null },
      })?.detail,
    ).toBeNull();
  });

  it('プレイ動画の通知で、シナリオを読めなければセッションの詳細に移る', () => {
    expect(
      buildNotificationView({
        ...notificationExamples.videoRegistered,
        session: { ...confirmedSession(), scenario: null },
      })?.href,
    ).toBe('/sessions/session-train');
  });

  it('枠が複数あるときは、いちばん早い日程を出す', () => {
    const session = confirmedSession();
    expect(
      buildNotificationView({
        ...notificationExamples.dateConfirmed,
        session: {
          ...session,
          schedule_blocks: [
            {
              start_at: '2026-12-12T04:00:00+00:00',
              end_at: '2026-12-12T09:00:00+00:00',
            },
            ...session.schedule_blocks,
          ],
        },
      })?.detail,
    ).toBe('12月5日（土） 13:00〜18:00');
  });

  it('遊んだ日を残して決め直したときは、新しく決まった日程を出す', () => {
    const session = confirmedSession();
    expect(
      buildNotificationView({
        ...notificationExamples.dateConfirmed,
        created_at: '2026-12-07T01:00:00+00:00',
        session: {
          ...session,
          schedule_blocks: [
            ...session.schedule_blocks,
            {
              start_at: '2026-12-19T04:00:00+00:00',
              end_at: '2026-12-19T09:00:00+00:00',
            },
          ],
        },
      })?.detail,
    ).toBe('12月19日（土） 13:00〜18:00');
  });
});
