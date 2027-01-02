import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import { isNil } from 'ramda';
import { describe, expect, it } from 'vitest';

import * as stories from './NotificationRow.stories';

import { notificationExamples } from '@/app/(main)/notifications/__mocks__/notificationMocks';

const {
  ApplicationReceived,
  ApplicationApproved,
  ApplicationRejected,
  ApplicationRejectedUnviewable,
  ParticipantAdded,
  ParticipantRemoved,
  ParticipantRemovedLinkOnly,
  ParticipantRemovedUnviewable,
  ParticipantRemovedWithoutMessage,
  ParticipantWithdrawn,
  KeeperReplaced,
  KeeperReplacedUnviewable,
  ScheduleRequestedOnApproval,
  ScheduleRequestedOnReschedule,
  ScheduleRequestedOnRescheduleWithoutMessage,
  DateConfirmed,
  ScenarioDecided,
  SessionCancelled,
  SessionInvited,
  VideoRegistered,
  CharacterSheetRequested,
  ActorDeleted,
  FeedbackStatusChanged,
  FeedbackComment,
  Read,
} = composeStories(stories);

/** 行の1行目（見出し）と2行目（補足）を読む。 */
const readLines = () => {
  const link = screen.getByRole('link');
  const title = link.querySelector('[data-part="title"]')?.textContent;
  const detail =
    link.querySelector('[data-part="detail"]')?.textContent ?? null;
  return { title, detail };
};

describe('通知の行の文言', () => {
  it(
    '招待の通知は、1行目に「あおいさんから「深海卓」に招待されました」を出し、押すと募集の詳細に移る',
    { meta: { criteria: ['notifications.display.session-invited'] } },
    () => {
      render(<SessionInvited />);
      expect(readLines()).toEqual({
        title: 'あおいさんから「深海卓」に招待されました',
        detail: null,
      });
      expect(screen.getByRole('link')).toHaveAttribute(
        'href',
        '/recruitments/session-link-only',
      );
    },
  );

  it('参加申請が届いた通知は、1行目に「ゆずさんが「夜明けのない図書館」に参加を申請しました」を出す', () => {
    render(<ApplicationReceived />);
    expect(readLines().title).toBe(
      'ゆずさんが「夜明けのない図書館」に参加を申請しました',
    );
  });

  it('承認の通知は、1行目に「「夜明けのない図書館」への参加が承認されました」を出す', () => {
    render(<ApplicationApproved />);
    expect(readLines().title).toBe(
      '「夜明けのない図書館」への参加が承認されました',
    );
  });

  it(
    '参加者に追加された通知は、1行目に「「夜明けのない図書館」の参加者に追加されました」を出す',
    { meta: { criteria: ['notifications.display.participant-added'] } },
    () => {
      render(<ParticipantAdded />);
      expect(readLines().title).toBe(
        '「夜明けのない図書館」の参加者に追加されました',
      );
    },
  );

  it(
    '辞退の通知は、1行目に「ゆずさんが「夜明けのない図書館」を辞退しました」を出す',
    { meta: { criteria: ['notifications.display.participant-withdrawn'] } },
    () => {
      render(<ParticipantWithdrawn />);
      expect(readLines().title).toBe(
        'ゆずさんが「夜明けのない図書館」を辞退しました',
      );
    },
  );

  it(
    '参加者から外された通知は、1行目に「「深海卓」の参加者から外れました」、2行目に主催者のメッセージを出す',
    { meta: { criteria: ['notifications.display.participant-removed'] } },
    () => {
      const { unmount } = render(<ParticipantRemoved />);
      expect(readLines()).toEqual({
        title: '「深海卓」の参加者から外れました',
        detail: '連絡が取れないため、今回は席を空けさせてください',
      });
      unmount();

      // メッセージが無ければ2行目を出さない
      render(<ParticipantRemovedWithoutMessage />);
      expect(readLines()).toEqual({
        title: '「深海卓」の参加者から外れました',
        detail: null,
      });
    },
  );

  it(
    'GM が交代した通知は、1行目に「「深海卓」の GM が交代しました」を出す',
    { meta: { criteria: ['notifications.display.keeper-replaced'] } },
    () => {
      render(<KeeperReplaced />);
      expect(readLines()).toEqual({
        title: '「深海卓」の GM が交代しました',
        detail: null,
      });
    },
  );

  it(
    '申請がまとめて断られた通知は、1行目に「「深海卓」への参加申請は見送りになりました」、2行目に書かれた理由を出す',
    { meta: { criteria: ['notifications.display.bulk-rejected'] } },
    () => {
      const { unmount } = render(<ApplicationRejected />);
      expect(readLines()).toEqual({
        title: '「深海卓」への参加申請は見送りになりました',
        detail: '席が埋まったため、今回は見送らせてください',
      });
      unmount();

      // 理由が無ければ2行目を出さない
      const { container } = render(<ApplicationRejectedUnviewable />);
      expect(container.querySelector('[data-part="title"]')).toHaveTextContent(
        '「深海卓」への参加申請は見送りになりました',
      );
      expect(container.querySelector('[data-part="detail"]')).toBeNull();
    },
  );

  it(
    '日程の調整中に承認された通知は、1行目に「「深海卓」への参加が承認されました。スケジュール調整に参加してください」を出す',
    {
      meta: {
        criteria: ['notifications.display.schedule-requested-on-approval'],
      },
    },
    () => {
      render(<ScheduleRequestedOnApproval />);
      expect(readLines().title).toBe(
        '「深海卓」への参加が承認されました。スケジュール調整に参加してください',
      );
    },
  );

  it(
    '日程の再調整が始まった通知は、1行目に「「深海卓」の日程を再調整します。スケジュールを見直してください」、2行目に主催者のメッセージを出す',
    {
      meta: {
        criteria: ['notifications.display.schedule-requested-on-reschedule'],
      },
    },
    () => {
      const title =
        '「深海卓」の日程を再調整します。スケジュールを見直してください';
      const { unmount } = render(<ScheduleRequestedOnReschedule />);
      expect(readLines()).toEqual({
        title,
        detail: 'GMの都合がつかなくなりました。来週以降で調整させてください',
      });
      unmount();

      // メッセージが無ければ2行目を出さない
      render(<ScheduleRequestedOnRescheduleWithoutMessage />);
      expect(readLines()).toEqual({ title, detail: null });
    },
  );

  it(
    'キャラシの依頼の通知は、1行目に「「深海卓」のキャラシを登録してください」を出す',
    { meta: { criteria: ['notifications.display.character-sheet-requested'] } },
    () => {
      render(<CharacterSheetRequested />);
      expect(readLines().title).toBe('「深海卓」のキャラシを登録してください');
    },
  );

  it(
    '操作した人が退会した参加申請の通知は、1行目に「退会した利用者が「夜明けのない図書館」に参加を申請しました」を出す',
    {
      meta: {
        criteria: [
          'notifications.display.actor-deleted',
          'settings.withdrawal.done.name#notification',
        ],
      },
    },
    () => {
      render(<ActorDeleted />);
      expect(readLines().title).toBe(
        '退会した利用者が「夜明けのない図書館」に参加を申請しました',
      );
    },
  );

  it('フィードバックの状態が変わった通知は、1行目に「「ダークモードに対応してほしい」が対応中になりました」を出す', () => {
    render(<FeedbackStatusChanged />);
    expect(readLines().title).toBe(
      '「ダークモードに対応してほしい」が対応中になりました',
    );
  });

  it(
    '日程が決まった通知は、2行目に確定している日程の日時を出し、決め直したあとは新しい日時を出す',
    { meta: { criteria: ['notifications.display.date-confirmed'] } },
    () => {
      const { rerender } = render(<DateConfirmed />);
      expect(readLines()).toEqual({
        title: '「廃線ラストトレイン卓」の日程が決まりました',
        detail: '12月5日（土） 13:00〜18:00',
      });

      // 遊んだ日を残して決め直した
      const { session } = notificationExamples.dateConfirmed;
      if (isNil(session)) throw new Error('例にセッションがありません');
      rerender(
        <DateConfirmed
          notification={{
            ...notificationExamples.dateConfirmed,
            created_at: '2026-12-07T01:00:00+00:00',
            session: {
              ...session,
              schedule_blocks: [
                ...session.schedule_blocks,
                {
                  start_at: '2026-12-19T10:00:00+00:00',
                  end_at: '2026-12-19T13:00:00+00:00',
                },
              ],
            },
          }}
        />,
      );
      expect(readLines()).toEqual({
        title: '「廃線ラストトレイン卓」の日程が決まりました',
        detail: '12月19日（土） 19:00〜22:00',
      });
    },
  );

  it(
    'シナリオが決まった通知は、2行目にシナリオ名を出し、押すとセッションの詳細に移る',
    { meta: { criteria: ['notifications.display.scenario-decided'] } },
    () => {
      render(<ScenarioDecided />);
      expect(readLines()).toEqual({
        title: '「深海卓」のシナリオが決まりました',
        detail: '狂気山脈',
      });
      expect(screen.getByRole('link')).toHaveAttribute(
        'href',
        '/sessions/session-deepsea',
      );
    },
  );

  it(
    'プレイ動画が登録された通知は、押すとシナリオの詳細のプレイ動画の節に移る',
    { meta: { criteria: ['notifications.display.video-registered'] } },
    () => {
      render(<VideoRegistered />);
      expect(readLines()).toEqual({
        title: 'あかねさんが「深海卓」のプレイ動画を登録しました',
        detail: null,
      });
      expect(screen.getByRole('link')).toHaveAttribute(
        'href',
        '/scenarios/scenario-mountains#videos',
      );
    },
  );

  it(
    '中止の通知は、2行目を出さない',
    { meta: { criteria: ['notifications.display.session-cancelled'] } },
    () => {
      render(<SessionCancelled />);
      expect(readLines()).toEqual({
        title: '「深海卓」が中止になりました',
        detail: null,
      });
    },
  );

  it(
    '運営のコメントの通知は、2行目にコメントの本文を出す',
    { meta: { criteria: ['notifications.display.feedback-comment'] } },
    () => {
      render(<FeedbackComment />);
      expect(readLines()).toEqual({
        title: '「スマホで募集を絞り込みたい」に運営がコメントしました',
        detail: '次の更新で、募集一覧の絞り込みをスマホでも使えるようにします',
      });
    },
  );
});

describe('通知の行の未読', () => {
  it(
    '未読の行は、時刻のあとに「未読」と読み上げられる',
    { meta: { criteria: ['notifications.display.unread-dot'] } },
    () => {
      render(<ApplicationReceived />);
      expect(screen.getByRole('link')).toHaveTextContent(/未読$/);
    },
  );

  it(
    '既読の行は、「未読」と読み上げられない',
    { meta: { criteria: ['notifications.display.unread-dot'] } },
    () => {
      render(<Read />);
      expect(screen.getByRole('link')).not.toHaveTextContent('未読');
    },
  );
});

describe('通知の行の移る先', () => {
  it(
    '参加申請が届いた通知を押すと、そのセッションの参加申請の画面に移る',
    { meta: { criteria: ['notifications.link.application-received'] } },
    () => {
      render(<ApplicationReceived />);
      expect(screen.getByRole('link')).toHaveAttribute(
        'href',
        '/sessions/session-library/applications',
      );
    },
  );

  it(
    'スケジュールの提出の依頼を押すと、そのセッションのスケジュールの提出の画面に移る',
    { meta: { criteria: ['notifications.link.schedule-requested'] } },
    () => {
      for (const Story of [
        ScheduleRequestedOnApproval,
        ScheduleRequestedOnReschedule,
      ]) {
        const { unmount } = render(<Story />);
        expect(screen.getByRole('link')).toHaveAttribute(
          'href',
          '/sessions/session-deepsea/schedule/availability',
        );
        unmount();
      }
    },
  );

  it(
    'ほかのセッションの通知を押すと、そのセッションの詳細に移る',
    { meta: { criteria: ['notifications.link.other-session'] } },
    () => {
      const cases = [
        [ApplicationApproved, '/sessions/session-library'],
        [ParticipantAdded, '/sessions/session-library'],
        [ParticipantWithdrawn, '/sessions/session-library'],
        [DateConfirmed, '/sessions/session-train'],
        [SessionCancelled, '/sessions/session-deepsea'],
        [CharacterSheetRequested, '/sessions/session-deepsea'],
      ] as const;
      for (const [Story, href] of cases) {
        const { unmount } = render(<Story />);
        expect(screen.getByRole('link')).toHaveAttribute('href', href);
        unmount();
      }
    },
  );

  it(
    '全体公開のセッションの、一括拒否の通知か GM が交代した通知を押すと、そのセッションの詳細に移る',
    { meta: { criteria: ['notifications.link.left-session-public'] } },
    () => {
      for (const Story of [ApplicationRejected, KeeperReplaced]) {
        const { unmount } = render(<Story />);
        expect(screen.getByRole('link')).toHaveAttribute(
          'href',
          '/sessions/session-deepsea',
        );
        unmount();
      }
    },
  );

  it(
    '見られないセッションの、一括拒否・GM の交代・参加者から外された通知は、文言だけを出してリンクにもボタンにもしない',
    { meta: { criteria: ['notifications.a11y.no-link-row'] } },
    () => {
      for (const [Story, title] of [
        [
          ApplicationRejectedUnviewable,
          '「深海卓」への参加申請は見送りになりました',
        ],
        [KeeperReplacedUnviewable, '「深海卓」の GM が交代しました'],
        [ParticipantRemovedUnviewable, '「深海卓」の参加者から外れました'],
      ] as const) {
        const { unmount } = render(<Story />);
        expect(screen.getByText(title)).toBeVisible();
        expect(screen.queryByRole('link')).toBeNull();
        expect(screen.queryByRole('button')).toBeNull();
        unmount();
      }
    },
  );

  it('URL を知っている人だけのセッションから外された通知は、行を読めなくても詳細に移る', () => {
    render(<ParticipantRemovedLinkOnly />);
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      '/sessions/session-link-only',
    );
  });

  it(
    '全体公開のセッションの参加者から外された通知は、そのセッションの詳細に移る',
    { meta: { criteria: ['notifications.link.participant-removed'] } },
    () => {
      render(<ParticipantRemoved />);
      expect(screen.getByRole('link')).toHaveAttribute(
        'href',
        '/sessions/session-deepsea',
      );
    },
  );

  it(
    'フィードバックの通知を押すと、そのフィードバックの詳細に移る',
    { meta: { criteria: ['notifications.link.feedback'] } },
    () => {
      const cases = [
        [FeedbackStatusChanged, '/feedback/feedback-dark'],
        [FeedbackComment, '/feedback/feedback-filter'],
      ] as const;
      for (const [Story, href] of cases) {
        const { unmount } = render(<Story />);
        expect(screen.getByRole('link')).toHaveAttribute('href', href);
        unmount();
      }
    },
  );
});
