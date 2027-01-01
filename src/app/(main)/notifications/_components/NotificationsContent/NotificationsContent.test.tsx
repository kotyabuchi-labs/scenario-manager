import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  filterNotifications,
  notificationNow,
} from '../../__mocks__/notificationMocks';
import { markAllNotificationsReadAction } from '../../actions';
import { NotificationsContent } from './NotificationsContent';

import { SystemMessage } from '@/components/blocks/SystemMessage';
import { err, ok } from '@/types/result';

import type { NotificationItem } from '../../interface';

const SESSION_UNREAD = 'ゆずさんが「夜明けのない図書館」に参加を申請しました';
const SESSION_READ = '「夜明けのない図書館」への参加が承認されました';
const FEEDBACK_UNREAD =
  '「スマホで募集を絞り込みたい」に運営がコメントしました';
const FEEDBACK_READ = '「ダークモードに対応してほしい」が対応中になりました';

vi.mock('../../actions', () => ({
  markNotificationReadAction: vi.fn(),
  markAllNotificationsReadAction: vi.fn(),
}));

const renderAt = (
  searchParams = '',
  notifications: NotificationItem[] = filterNotifications,
) => {
  render(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <SystemMessage />
      <NotificationsContent
        notifications={notifications}
        now={notificationNow}
      />
    </NuqsTestingAdapter>,
  );
  return userEvent.setup();
};

/** 一覧に出ている通知の1行目を、上から順に読む。 */
const shownTitles = () =>
  Array.from(document.querySelectorAll('[data-part="title"]')).map(
    (title) => title.textContent,
  );

const viewToggle = () => screen.getByRole('group', { name: '表示する通知' });
const viewButton = (name: '未読だけ' | 'すべて') =>
  within(viewToggle()).getByRole('button', { name });
const categoryButton = (name: RegExp) =>
  within(screen.getByRole('list', { name: '通知の種類' })).getByRole('button', {
    name,
  });

describe('通知の画面の絞り込み', () => {
  it(
    '絞り込みを指定せずに開くと、未読の通知だけが出て「未読だけ」が選ばれている',
    {
      meta: {
        criteria: [
          'notifications.display.application-received',
          'notifications.list.default-unread',
        ],
      },
    },
    () => {
      renderAt();
      expect(shownTitles()).toEqual([SESSION_UNREAD, FEEDBACK_UNREAD]);
      expect(viewButton('未読だけ')).toHaveAttribute('aria-pressed', 'true');
    },
  );

  it(
    '種類で「セッション」を選ぶと、セッションの通知だけが出る',
    { meta: { criteria: ['notifications.list.filter-category'] } },
    async () => {
      const user = renderAt('?view=all');
      await user.click(categoryButton(/^セッション/));
      expect(shownTitles()).toEqual([SESSION_UNREAD, SESSION_READ]);
    },
  );

  it(
    '「すべて」を選ぶと、既読の通知も出る',
    {
      meta: {
        criteria: [
          'notifications.display.application-approved',
          'notifications.display.feedback-status-changed',
          'notifications.list.filter-all',
        ],
      },
    },
    async () => {
      const user = renderAt();
      await user.click(viewButton('すべて'));
      expect(shownTitles()).toEqual([
        SESSION_UNREAD,
        SESSION_READ,
        FEEDBACK_UNREAD,
        FEEDBACK_READ,
      ]);
    },
  );

  it(
    '「すべて」を選んだあとで「未読だけ」を選ぶと、未読の通知だけが出る',
    { meta: { criteria: ['notifications.list.filter-unread'] } },
    async () => {
      const user = renderAt('?view=all');
      await user.click(viewButton('未読だけ'));
      expect(shownTitles()).toEqual([SESSION_UNREAD, FEEDBACK_UNREAD]);
    },
  );

  it(
    '種類と「未読だけ」を選んだ状態の URL を開くと、同じ絞り込みで出る',
    { meta: { criteria: ['notifications.list.filter-in-url'] } },
    () => {
      renderAt('?category=feedback&view=unread');
      expect(shownTitles()).toEqual([FEEDBACK_UNREAD]);
      expect(categoryButton(/^フィードバック/)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(viewButton('未読だけ')).toHaveAttribute('aria-pressed', 'true');
    },
  );

  it(
    '切り替えのボタンは、選ばれているものだけ aria-pressed="true" を持つ',
    { meta: { criteria: ['notifications.a11y.filter-pressed'] } },
    () => {
      renderAt('?category=session&view=all');
      expect(categoryButton(/^すべて/)).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      expect(categoryButton(/^セッション/)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(categoryButton(/^フィードバック/)).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      expect(viewButton('未読だけ')).toHaveAttribute('aria-pressed', 'false');
      expect(viewButton('すべて')).toHaveAttribute('aria-pressed', 'true');
    },
  );
});

describe('狭い画面の種類のチェックボックス', () => {
  const check = (name: RegExp) =>
    within(screen.getByRole('group', { name: '表示する種類' })).getByRole(
      'checkbox',
      { name },
    );

  it(
    '最初は両方にチェックが入り、「フィードバック」を外すとセッションの通知だけが出る',
    { meta: { criteria: ['notifications.list.filter-category-checks'] } },
    async () => {
      const user = renderAt('?view=all');
      expect(check(/^セッション/)).toBeChecked();
      expect(check(/^フィードバック/)).toBeChecked();
      await user.click(check(/^フィードバック/));
      expect(shownTitles()).toEqual([SESSION_UNREAD, SESSION_READ]);
      expect(check(/^フィードバック/)).not.toBeChecked();
      // もう一度チェックすると、両方の通知が出る
      await user.click(check(/^フィードバック/));
      expect(shownTitles()).toHaveLength(4);
    },
  );

  it(
    'すべて外すと1件も出さず、種類が選ばれていないことを出す。「すべて既読にする」は押せない',
    {
      meta: {
        criteria: [
          'notifications.list.filter-category-none',
          'notifications.list.filter-category-select-all',
        ],
      },
    },
    async () => {
      const user = renderAt('?view=all');
      await user.click(check(/^セッション/));
      await user.click(check(/^フィードバック/));
      expect(shownTitles()).toEqual([]);
      expect(screen.getByText('通知の種類が選ばれていません')).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'すべて既読にする' }),
      ).toHaveAttribute('aria-disabled', 'true');
      // 1つ選び直すと、その種類だけが出る
      await user.click(check(/^フィードバック/));
      expect(shownTitles()).toEqual([FEEDBACK_UNREAD, FEEDBACK_READ]);
      // まとめて選び直すと、すべての種類が出る
      await user.click(check(/^フィードバック/));
      await user.click(
        screen.getByRole('button', { name: 'すべての種類を選択' }),
      );
      expect(check(/^セッション/)).toBeChecked();
      expect(check(/^フィードバック/)).toBeChecked();
      expect(shownTitles().length).toBeGreaterThan(2);
    },
  );
});

describe('既読にした通知が「未読だけ」の一覧から消えるとき', () => {
  const rows = () =>
    screen
      .getAllByRole('listitem', { hidden: true })
      .filter((row) => row.querySelector('[data-part="title"]') !== null);

  it(
    '行は閉じる動きの間だけ操作できない形で残り、終わると消える',
    { meta: { criteria: ['notifications.list.leave-by-closing'] } },
    async () => {
      vi.mocked(markAllNotificationsReadAction).mockResolvedValue(
        ok(undefined),
      );
      const user = renderAt();
      await user.click(
        screen.getByRole('button', { name: 'すべて既読にする' }),
      );
      expect(rows()).toHaveLength(2);
      for (const row of rows()) expect(row).toHaveAttribute('inert');
      await waitFor(() => expect(shownTitles()).toEqual([]));
      expect(screen.getByText('未読の通知はありません')).toBeVisible();
    },
  );

  it('絞り込みを変えて一覧から外れる行は、残さずにすぐ入れ替える', async () => {
    const user = renderAt('?view=all');
    await user.click(viewButton('未読だけ'));
    expect(rows()).toHaveLength(2);
    for (const row of rows()) expect(row).not.toHaveAttribute('inert');
  });

  it('既読にできなかったら、閉じかけた行を元に戻す', async () => {
    vi.mocked(markAllNotificationsReadAction).mockResolvedValue(
      err({ message: '保存の失敗の内部の文' }),
    );
    const user = renderAt();
    await user.click(screen.getByRole('button', { name: 'すべて既読にする' }));
    expect(await screen.findByText('未読 2件')).toBeInTheDocument();
    expect(shownTitles()).toEqual([SESSION_UNREAD, FEEDBACK_UNREAD]);
    for (const row of rows()) expect(row).not.toHaveAttribute('inert');
  });
});

describe('通知の画面の空の表示', () => {
  it(
    '通知が1件も無いときに「すべて」を選ぶと、「通知はまだありません」と出る',
    { meta: { criteria: ['notifications.list.empty'] } },
    async () => {
      const user = renderAt('', []);
      await user.click(viewButton('すべて'));
      expect(screen.getByText('通知はまだありません')).toBeVisible();
    },
  );

  it(
    '未読の通知が無いときに開くと、「未読の通知はありません」と出る',
    { meta: { criteria: ['notifications.list.empty-unread'] } },
    () => {
      renderAt(
        '',
        filterNotifications.map((item) => ({ ...item, is_read: true })),
      );
      expect(screen.getByText('未読の通知はありません')).toBeVisible();
      expect(shownTitles()).toEqual([]);
    },
  );

  it(
    '「すべての通知を見る」を押すと、「すべて」が選ばれて既読の通知が出る',
    { meta: { criteria: ['notifications.list.empty-unread-show-all'] } },
    async () => {
      const user = renderAt(
        '',
        filterNotifications.map((item) => ({ ...item, is_read: true })),
      );
      await user.click(
        screen.getByRole('button', { name: 'すべての通知を見る' }),
      );
      expect(viewButton('すべて')).toHaveAttribute('aria-pressed', 'true');
      expect(shownTitles()).toEqual([
        SESSION_UNREAD,
        SESSION_READ,
        FEEDBACK_UNREAD,
        FEEDBACK_READ,
      ]);
    },
  );

  it('「すべての通知を見る」を押すと、押したボタンが消えるのでフォーカスが見出しへ移る', async () => {
    const user = renderAt(
      '',
      filterNotifications.map((item) => ({ ...item, is_read: true })),
    );
    await user.click(
      screen.getByRole('button', { name: 'すべての通知を見る' }),
    );
    expect(
      screen.getByRole('heading', { level: 1, name: '通知' }),
    ).toHaveFocus();
  });
});

describe('すべて既読にする', () => {
  const markAll = () =>
    screen.getByRole('button', { name: 'すべて既読にする' });

  beforeEach(() => {
    vi.mocked(markAllNotificationsReadAction).mockReset();
  });

  it(
    '種類で「フィードバック」を選んで押すと、その種類だけを既読にし、セッションの未読は残る',
    { meta: { criteria: ['notifications.list.mark-all-read-in-category'] } },
    async () => {
      vi.mocked(markAllNotificationsReadAction).mockResolvedValue(
        ok(undefined),
      );
      const user = renderAt('?view=all&category=feedback');
      await user.click(markAll());
      expect(markAllNotificationsReadAction).toHaveBeenCalledWith({
        category: 'feedback',
      });
      expect(screen.getByText('未読 0件')).toBeInTheDocument();
      await user.click(categoryButton(/^セッション/));
      expect(screen.getByText('未読 1件')).toBeInTheDocument();
    },
  );

  it('選んでいる種類に未読が無いときは押せない', () => {
    renderAt(
      '',
      filterNotifications.map((item) => ({ ...item, is_read: true })),
    );
    expect(markAll()).toHaveAttribute('aria-disabled', 'true');
  });

  it('押したあとも、押せなくなったボタンにフォーカスが残る', async () => {
    vi.mocked(markAllNotificationsReadAction).mockResolvedValue(ok(undefined));
    const user = renderAt('?view=all');
    await user.click(markAll());
    expect(markAll()).toHaveAttribute('aria-disabled', 'true');
    expect(markAll()).toHaveFocus();
  });

  it('失敗すると未読の表示に戻り、画面の上部に既読にできなかったことを出す', async () => {
    vi.mocked(markAllNotificationsReadAction).mockResolvedValue(
      err({ message: '保存の失敗の内部の文' }),
    );
    const user = renderAt('?view=all');
    await user.click(markAll());
    expect(
      await screen.findByText('通知を既読にできませんでした'),
    ).toBeInTheDocument();
    // 未読の表示が戻るのは保存の処理が終わったあと（エラーの表示より後）なので、出るまで待つ
    expect(await screen.findByText('未読 2件')).toBeInTheDocument();
  });

  it(
    '応答が途切れても、送り直して保存できれば、既読の表示のまま何も知らせない',
    { meta: { criteria: ['notifications.read.answer-lost#page'] } },
    async () => {
      vi.mocked(markAllNotificationsReadAction)
        .mockReset()
        .mockRejectedValueOnce(new Error('Failed to fetch'))
        .mockResolvedValue(ok(undefined));
      const user = renderAt('?view=all');
      await user.click(markAll());
      await waitFor(() =>
        expect(markAllNotificationsReadAction).toHaveBeenCalledTimes(2),
      );
      expect(markAll()).toHaveAttribute('aria-disabled', 'true');
      expect(screen.queryByText(/既読にでき/)).toBeNull();
      expect(screen.queryByText('未読 2件')).toBeNull();
    },
  );

  it(
    '送り直しても応答が無ければ、未読の表示に戻し、確認できなかったことを知らせる',
    { meta: { criteria: ['notifications.read.no-answer#page'] } },
    async () => {
      vi.mocked(markAllNotificationsReadAction).mockRejectedValue(
        new Error('Failed to fetch'),
      );
      const user = renderAt('?view=all');
      await user.click(markAll());
      expect(
        await screen.findByText(
          'サーバーに接続できず、通知を既読にできたか確認できませんでした',
        ),
      ).toBeInTheDocument();
      expect(await screen.findByText('未読 2件')).toBeInTheDocument();
    },
  );

  it(
    '利用者を確認できずに失敗すると、既読にできなかったことに続けて理由を出す',
    { meta: { criteria: ['notifications.read.error-unconfirmed'] } },
    async () => {
      const reason = '利用者を確認できませんでした';
      vi.mocked(markAllNotificationsReadAction).mockResolvedValueOnce(
        err({ reason: 'unavailable', message: reason }),
      );
      const user = renderAt('?view=all');
      await user.click(markAll());
      expect(
        await screen.findByText(`通知を既読にできませんでした。${reason}`),
      ).toBeInTheDocument();
      expect(await screen.findByText('未読 2件')).toBeInTheDocument();
    },
  );
});
