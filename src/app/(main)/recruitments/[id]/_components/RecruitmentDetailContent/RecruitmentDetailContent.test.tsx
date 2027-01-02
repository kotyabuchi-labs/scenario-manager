import { composeStories } from '@storybook/react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { fn } from 'storybook/test';
import { describe, expect, it, vi } from 'vitest';

import { recruitmentDetailPath } from '../../../__mocks__/RecruitmentsStoryFrame';
import * as stories from './RecruitmentDetailContent.stories';

import { mockSession } from '@/app/(main)/sessions/[id]/__mocks__/detailMocks';
import { err, ok, type Result } from '@/types/result';

import type { ActionFailure } from '@/lib/actionFailure';
import type { RecruitmentDetailContentProps } from './RecruitmentDetailContent';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => recruitmentDetailPath,
  useSearchParams: () => new URLSearchParams(),
}));

const { Default, Full, Guest, Pending, Unscheduled } = composeStories(stories);

/** 参加までの流れの index 番目の段階を返す。無ければテストを失敗させる。 */
const getStep = (steps: HTMLElement[], index: number) => {
  const step = steps[index];
  if (isNil(step)) throw new Error(`${index + 1}番目の段階がありません`);
  return step;
};

describe('募集詳細の本文', () => {
  it(
    '募集の先頭と開催日・空き・プレイ時間・ツールを表示する',
    { meta: { criteria: ['users.url.site-links#recruitment-host'] } },
    () => {
      render(<Default />);

      expect(screen.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
        'href',
        '/recruitments',
      );
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: '深淵の呼び声 - 第1回セッション',
        }),
      ).toBeVisible();
      expect(screen.getByText('クトゥルフ神話TRPG')).toBeVisible();
      expect(screen.getByText('初心者歓迎')).toBeVisible();
      expect(screen.getByRole('link', { name: /GM.*GM太郎/ })).toHaveAttribute(
        'href',
        '/users/@GM太郎',
      );
      expect(
        screen.getByRole('link', { name: 'シナリオ 深淵の呼び声' }),
      ).toHaveAttribute('href', '/scenarios/01HSCENARIO000000000000001');
      expect(screen.getByText('募集開始')).toBeVisible();
      expect(screen.getByText('2月1日')).toHaveAttribute(
        'datetime',
        Default.args.session?.createdAt,
      );

      for (const value of [
        '開催日',
        '12月13日（日）',
        '14:00〜18:00',
        '空き',
        '残り2席',
        'PL 3人まで',
        'プレイ時間',
        '3〜4時間',
        'ツール',
        'Discord',
        'ココフォリア',
      ]) {
        expect(screen.getByText(value, { exact: true })).toBeVisible();
      }
    },
  );

  it('GM が退会したあとは「GM 未定」ではなく「退会した利用者」と表示し、リンクにしない', () => {
    const keeperId = mockSession.keeper?.userId;
    render(
      <Default
        session={{
          ...mockSession,
          keeper: { userId: keeperId ?? '', userName: null },
          participants: mockSession.participants.map((participant) =>
            participant.userId === keeperId
              ? { ...participant, user: null }
              : participant,
          ),
        }}
      />,
    );

    const intro = screen.getByRole('heading', { level: 1 }).closest('header');
    if (isNil(intro)) throw new Error('募集の見出しがありません');
    expect(within(intro).getByText('退会した利用者')).toBeVisible();
    expect(within(intro).queryByText('GM 未定')).toBeNull();
    expect(
      within(intro).queryByRole('link', { name: /退会した利用者/ }),
    ).toBeNull();
  });

  it('GM が辞退しても、PL の定員は変わらない', () => {
    render(
      <Default
        session={{
          ...mockSession,
          maxParticipantCount: 4,
          remainingSeatCount: 2,
          keeper: null,
        }}
      />,
    );

    expect(screen.getByText('PL 3人まで', { exact: true })).toBeVisible();
  });

  it('本文に確定した参加者と残り席を出し、右の案内に申請カードと各セクションへの目次を表示する', () => {
    render(<Default />);

    const description = screen.getByRole('region', { name: '募集文' });
    expect(
      within(description).getByRole('heading', { level: 2, name: '募集文' }),
    ).toBeInTheDocument();
    expect(description).toHaveTextContent(
      'クトゥルフ神話TRPGのオンラインセッションです。初心者歓迎！',
    );

    const members = screen.getByRole('region', { name: '参加者 2 / 4人' });
    expect(within(members).getByText('GM太郎')).toBeVisible();
    expect(within(members).getByText('プレイヤーA')).toBeVisible();
    expect(within(members).queryByText('プレイヤーB')).not.toBeInTheDocument();
    expect(within(members).getAllByText('空き席')).toHaveLength(2);

    const flow = screen.getByRole('region', { name: '参加までの流れ' });
    expect(within(flow).getByRole('list').tagName).toBe('OL');
    const steps = within(flow).getAllByRole('listitem');
    expect(steps).toHaveLength(3);
    expect(steps[0]).toHaveAttribute('aria-current', 'step');
    expect(steps[1]).not.toHaveAttribute('aria-current');
    expect(steps[2]).not.toHaveAttribute('aria-current');
    const titles = ['参加を申請', 'GMが承認', 'セッションの準備'];
    for (const [index, title] of titles.entries()) {
      const step = within(getStep(steps, index));
      expect(step.getByText(title, { exact: true })).toBeVisible();
      expect(step.getByText(String(index + 1))).toHaveAttribute(
        'aria-hidden',
        'true',
      );
    }

    const aside = screen.getByRole('complementary', { name: '募集の案内' });
    expect(
      within(aside).getByRole('heading', {
        level: 2,
        name: '参加を申請する',
      }),
    ).toBeVisible();
    const toc = within(aside).getByRole('navigation', { name: '目次' });
    for (const [label, section] of [
      ['募集文', description],
      ['参加者', members],
      ['参加までの流れ', flow],
    ] as const) {
      expect(within(toc).getByRole('link', { name: label })).toHaveAttribute(
        'href',
        `#${section.id}`,
      );
    }
  });

  it('申請中は申請済みの段階に「済」を出し、GMの承認を現在地にする', () => {
    render(<Pending />);

    expect(screen.getByText('申請中', { exact: true })).toBeVisible();
    const flow = screen.getByRole('region', { name: '参加までの流れ' });
    const steps = within(flow).getAllByRole('listitem');
    expect(steps[0]).toHaveTextContent('済');
    // 「済」は番号と違い、段階の状態を伝えるので読み上げる
    expect(within(getStep(steps, 0)).getByText('済')).not.toHaveAttribute(
      'aria-hidden',
    );
    expect(steps[0]).not.toHaveAttribute('aria-current');
    expect(steps[1]).toHaveAttribute('aria-current', 'step');
    expect(steps[1]).toHaveTextContent('GMが承認');

    const aside = screen.getByRole('complementary', { name: '募集の案内' });
    expect(
      within(aside).getByRole('heading', {
        name: '参加申請の承認をお待ちください',
      }),
    ).toBeVisible();
    expect(
      within(aside).getByRole('button', { name: '申請を取り消す' }),
    ).toBeVisible();
  });

  it('満席でも観戦の申請を表示し、空き席の枠は表示しない', () => {
    render(<Full />);

    expect(screen.getByText('残り0席')).toBeVisible();
    expect(
      screen.getByRole('heading', { level: 2, name: '参加者 2 / 2人' }),
    ).toBeVisible();
    expect(screen.queryByText('空き席')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '観戦者' })).toBeVisible();
  });

  it('未ログインでも本文と申請の入口が見える', () => {
    render(<Guest />);

    expect(screen.getByRole('region', { name: '募集文' })).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'プレイヤーとして申請する' }),
    ).toBeVisible();
  });

  it('申請中は流れの現在地を先に更新し、送信できなければ元に戻す', async () => {
    const request = Promise.withResolvers<Result<void, ActionFailure>>();
    const user = userEvent.setup();
    const onApply = fn<RecruitmentDetailContentProps['onApply']>(
      () => request.promise,
    );
    render(<Default onApply={onApply} />);

    const flow = screen.getByRole('region', { name: '参加までの流れ' });
    const steps = within(flow).getAllByRole('listitem');
    await user.click(
      screen.getByRole('button', { name: 'プレイヤーとして申請する' }),
    );
    expect(screen.getByText('申請中', { exact: true })).toBeVisible();
    expect(steps[1]).toHaveAttribute('aria-current', 'step');

    await act(async () => {
      request.resolve(err({ message: '申請を送信できませんでした' }));
      await request.promise;
    });
    expect(
      screen.queryByText('申請中', { exact: true }),
    ).not.toBeInTheDocument();
    expect(steps[0]).toHaveAttribute('aria-current', 'step');
  });

  it('申請の成功後も表示を維持し、取り消すとバッジと流れが申請前に戻る', async () => {
    const request = Promise.withResolvers<Result<void, ActionFailure>>();
    const user = userEvent.setup();
    const onApply = fn<RecruitmentDetailContentProps['onApply']>(
      () => request.promise,
    );
    render(<Default onApply={onApply} />);

    const flow = screen.getByRole('region', { name: '参加までの流れ' });
    const steps = within(flow).getAllByRole('listitem');
    await user.click(
      screen.getByRole('button', { name: 'プレイヤーとして申請する' }),
    );
    expect(screen.getByText('申請中', { exact: true })).toBeVisible();
    expect(steps[1]).toHaveAttribute('aria-current', 'step');

    await act(async () => {
      request.resolve(ok(undefined));
      await request.promise;
    });
    const cancel = screen.getByRole('button', { name: '申請を取り消す' });
    expect(cancel).toBeEnabled();
    expect(screen.getByText('申請中', { exact: true })).toBeVisible();
    expect(steps[1]).toHaveAttribute('aria-current', 'step');

    await user.click(cancel);
    const dialog = await screen.findByRole('alertdialog', {
      name: '参加申請を取り消しますか？',
    });
    await user.click(
      within(dialog).getByRole('button', { name: '申請を取り消す' }),
    );

    expect(
      await screen.findByRole('heading', { name: '参加を申請する' }),
    ).toBeVisible();
    expect(
      screen.queryByText('申請中', { exact: true }),
    ).not.toBeInTheDocument();
    expect(steps[0]).toHaveAttribute('aria-current', 'step');
    expect(steps[1]).not.toHaveAttribute('aria-current');
  });

  it('開催日時がないときは日程未定と表示する', () => {
    render(<Unscheduled />);

    expect(screen.getByText('日程未定')).toBeVisible();
    expect(screen.queryByText('14:00〜18:00')).not.toBeInTheDocument();
  });

  it('募集開始は、DB の日時を日本時間の日付で出す', () => {
    render(
      <Default
        session={{ ...mockSession, createdAt: '2026-01-31T16:11:00+00:00' }}
      />,
    );

    expect(screen.getByText('2月1日')).toBeVisible();
  });
});
