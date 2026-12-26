import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  recruitmentSessionId,
  recruitmentCardFixture as session,
} from './fixtures';
import { RecruitmentSessionCard } from './RecruitmentSessionCard';

import type { Route } from 'next';

const href = `/recruitments/${recruitmentSessionId}` as Route;

describe('募集カードの描画', () => {
  it('見出しのリンクに遷移先を設定し、開催日の確定した募集を表示する', () => {
    render(
      <RecruitmentSessionCard heading="h2" session={session} href={href} />,
    );

    expect(screen.getByRole('article')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: session.sessionName }),
    ).toBeInTheDocument();
    const link = screen.getByRole('link', { name: session.sessionName });
    expect(link).toHaveAttribute('href', href);
    expect(link).not.toHaveAttribute('aria-current');
    expect(screen.getByText('12月13日（日）').closest('time')).toHaveAttribute(
      'datetime',
      '2026-12-13',
    );
    expect(screen.getByText('日')).toBeVisible();
    expect(screen.getByText(session.systemName)).toBeInTheDocument();
    expect(screen.getByText('募集中')).toBeInTheDocument();
    expect(screen.getByText(session.sessionDescription)).toBeInTheDocument();
    expect(screen.queryByText('GM', { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText('主催')).not.toBeInTheDocument();
    expect(screen.queryByText('GM未定')).not.toBeInTheDocument();
    const creator = screen.getByText('しおり');
    expect(creator).toBeVisible();
    expect(creator).toHaveTextContent('作成者 しおり');
    expect(
      screen.getByText('作成者').closest('[aria-hidden="true"]'),
    ).toBeNull();
    expect(screen.getByText('し')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('avatar')).toHaveAttribute('data-size', 'xs');
    expect(screen.getByText('3〜4時間')).toBeInTheDocument();
    expect(screen.getByText('残り2席')).toBeInTheDocument();
    expect(screen.getByText('/ 4人')).toBeInTheDocument();
    expect(screen.queryByText('初心者歓迎')).not.toBeInTheDocument();
  });

  it('GM未定のチップを状態チップの直前に表示する', () => {
    render(
      <RecruitmentSessionCard
        heading="h2"
        session={{ ...session, isKeeperUndecided: true }}
      />,
    );

    const undecidedBadge = screen.getByText('GM未定');
    expect(undecidedBadge).toBeVisible();
    const phaseBadge = screen.getByText('募集中');
    expect(undecidedBadge.compareDocumentPosition(phaseBadge)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(screen.getByText('しおり')).toBeVisible();
  });

  it('フォロワーのみの募集だけに、そのチップを表示する', () => {
    const { rerender } = render(
      <RecruitmentSessionCard heading="h2" session={session} />,
    );
    expect(screen.queryByText('フォロワーのみ')).not.toBeInTheDocument();

    rerender(
      <RecruitmentSessionCard
        heading="h2"
        session={{ ...session, visibility: 'FOLLOWERS_ONLY' }}
      />,
    );
    expect(screen.getByText('フォロワーのみ')).toBeVisible();
  });

  it('作成者名が空で日程未定・定員なしの募集を表示する', () => {
    render(
      <RecruitmentSessionCard
        heading="h2"
        session={{
          ...session,
          scheduleDate: null,
          creatorName: ' ',
          remainingSeatCount: null,
          maxPlayer: null,
        }}
        href={href}
      />,
    );

    expect(screen.getByText('未定')).toBeInTheDocument();
    expect(screen.getByText('日程調整')).toBeInTheDocument();
    expect(screen.queryByTestId('avatar')).not.toBeInTheDocument();
    expect(screen.getByText('定員なし')).toBeInTheDocument();
  });

  it('シナリオの無い募集はセッション名を表示し、システムのチップを表示しない', () => {
    render(
      <RecruitmentSessionCard
        heading="h2"
        session={{
          ...session,
          scenarioName: '',
          systemName: '',
          systemColor: null,
          minPlaytime: null,
          maxPlaytime: null,
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { name: session.sessionName }),
    ).toBeVisible();
    expect(screen.queryByText(session.systemName)).not.toBeInTheDocument();
    expect(screen.queryByText('3〜4時間')).not.toBeInTheDocument();
  });

  it('準備中、初心者歓迎、満席を表示する', () => {
    const detailHref = `/sessions/${recruitmentSessionId}` as Route;
    render(
      <RecruitmentSessionCard
        heading="h2"
        session={{
          ...session,
          sessionPhase: 'PREPARATION',
          remainingSeatCount: 0,
          isBeginnerFriendly: true,
        }}
        href={detailHref}
      />,
    );

    expect(screen.getByText('準備中')).toBeInTheDocument();
    expect(screen.getByText('初心者歓迎')).toBeInTheDocument();
    expect(screen.getByText('満席')).toBeInTheDocument();
    expect(screen.queryByText('/ 4人')).not.toBeInTheDocument();
    const link = screen.getByRole('link', { name: session.sessionName });
    expect(link).toHaveAttribute('href', detailHref);
  });
});
