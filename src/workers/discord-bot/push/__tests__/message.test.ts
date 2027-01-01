import { describe, expect, it } from 'vitest';

import { buildNotificationMessage } from '../message';

import { notificationExamples } from '@/app/(main)/notifications/__mocks__/notificationMocks';
import { buildNotificationView } from '@/app/(main)/notifications/buildNotificationView';

import type { NotificationItem } from '@/app/(main)/notifications/interface';

const isNotViewable = ({ session, feedback }: NotificationItem) =>
  session === null && feedback === null;
/** 画面が本人の権限で読むとき、行を読めない代わりに名前だけが返る種類。Bot はセッションを直接読む */
const asReadByBot = (item: NotificationItem): NotificationItem =>
  isNotViewable(item) && item.left_session_name !== null
    ? {
        ...item,
        left_session_name: null,
        session: {
          game_session_id: 'session',
          session_name: item.left_session_name,
          schedule_phase: 'ADJUSTING',
          schedule_blocks: [],
          scenario: null,
        },
      }
    : item;

describe('ヘッダーの通知を OS の通知にする', () => {
  it(
    '題は種類の言葉、本文は通知の画面の行と同じ文になる',
    { meta: { criteria: ['settings.push.content'] } },
    () => {
      for (const [name, example] of Object.entries(notificationExamples)) {
        const view = buildNotificationView(example);
        if (view === null) throw new Error(`例の文がありません: ${name}`);
        expect(buildNotificationMessage(asReadByBot(example)), name).toEqual({
          title: view.kind,
          body:
            view.detail === null ? view.title : `${view.title}\n${view.detail}`,
          path: `/notifications/${example.notification_id}/open`,
        });
      }
    },
  );

  it(
    '2行目のある種類では、本文の2行目に日程などの補足が出る',
    { meta: { criteria: ['settings.push.content'] } },
    () => {
      expect(
        buildNotificationMessage(notificationExamples.dateConfirmed),
      ).toMatchObject({
        title: '日程',
        body: '「廃線ラストトレイン卓」の日程が決まりました\n12月5日（土） 13:00〜18:00',
      });
    },
  );

  it('対象が消えていれば、組み立てない', () => {
    expect(
      buildNotificationMessage({
        ...notificationExamples.dateConfirmed,
        session: null,
      }),
    ).toBeNull();
  });

  it('長いコメントでも、配信サービスが受け取れる大きさに収める', () => {
    for (const character of ['あ', '🎲', '\u0001', '"']) {
      const message = buildNotificationMessage({
        ...notificationExamples.feedbackComment,
        comment: { content: character.repeat(5000) },
      });
      expect(
        new TextEncoder().encode(JSON.stringify(message)).length,
      ).toBeLessThanOrEqual(3993);
      expect(message?.body.endsWith('…')).toBe(true);
      expect(message?.body.isWellFormed()).toBe(true);
    }
  });
});
