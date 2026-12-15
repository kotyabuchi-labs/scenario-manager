import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import * as stories from './NotificationRow.stories';

const {
  ApplicationReceived,
  ApplicationApproved,
  ParticipantAdded,
  ParticipantWithdrawn,
  ScheduleRequestedOnApproval,
  DateConfirmed,
  SessionCancelled,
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
  it.each([
    [
      ApplicationReceived,
      'ゆずさんが「夜明けのない図書館」に参加を申請しました',
    ],
    [ApplicationApproved, '「夜明けのない図書館」への参加が承認されました'],
    [ParticipantAdded, '「夜明けのない図書館」の参加者に追加されました'],
    [ParticipantWithdrawn, 'ゆずさんが「夜明けのない図書館」を辞退しました'],
    [
      ScheduleRequestedOnApproval,
      '「深海卓」への参加が承認されました。スケジュールを出してください',
    ],
    [CharacterSheetRequested, '「深海卓」のキャラシを登録してください'],
    [
      ActorDeleted,
      '退会したユーザーが「夜明けのない図書館」に参加を申請しました',
    ],
    [
      FeedbackStatusChanged,
      '「ダークモードに対応してほしい」が対応中になりました',
    ],
  ])('%o は1行目にその文言を出す', (Story, title) => {
    render(<Story />);
    expect(readLines().title).toBe(title);
  });

  it('日程が決まった通知は、2行目に確定している日程の日時を出す', () => {
    render(<DateConfirmed />);
    expect(readLines()).toEqual({
      title: '「廃線ラストトレイン卓」の日程が決まりました',
      detail: '12月5日（土） 13:00〜18:00',
    });
  });

  it('中止の通知は、2行目を出さない', () => {
    render(<SessionCancelled />);
    expect(readLines()).toEqual({
      title: '「深海卓」が中止になりました',
      detail: null,
    });
  });

  it('運営のコメントの通知は、2行目にコメントの本文を出す', () => {
    render(<FeedbackComment />);
    expect(readLines()).toEqual({
      title: '「スマホで募集を絞り込みたい」に運営がコメントしました',
      detail: '次の更新で、募集一覧の絞り込みをスマホでも使えるようにします',
    });
  });
});

describe('通知の行の未読', () => {
  it('未読の行には「未読」を出す', () => {
    render(<ApplicationReceived />);
    expect(screen.getByRole('link')).toHaveTextContent('未読');
  });

  it('既読の行には「未読」を出さない', () => {
    render(<Read />);
    expect(screen.getByRole('link')).not.toHaveTextContent('未読');
  });
});

describe('通知の行の移る先', () => {
  it.each([
    [ApplicationReceived, '/sessions/session-library/applications'],
    [
      ScheduleRequestedOnApproval,
      '/sessions/session-deepsea/schedule/availability',
    ],
    [ApplicationApproved, '/sessions/session-library'],
    [ParticipantAdded, '/sessions/session-library'],
    [ParticipantWithdrawn, '/sessions/session-library'],
    [DateConfirmed, '/sessions/session-train'],
    [SessionCancelled, '/sessions/session-deepsea'],
    [CharacterSheetRequested, '/sessions/session-deepsea'],
    [FeedbackStatusChanged, '/feedback/feedback-dark'],
    [FeedbackComment, '/feedback/feedback-filter'],
  ])('%o を押すと %s に移る', (Story, href) => {
    render(<Story />);
    expect(screen.getByRole('link')).toHaveAttribute('href', href);
  });
});
