import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EndedSessionDetailContent } from './EndedSessionDetailContent';

import type { EndedSessionView } from '../interface';

const sessionId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const scenario = {
  scenarioId: 'scenario-1',
  name: '廃線ラストトレイン',
  scenarioImageUrl: null,
  minPlaytime: 240,
  maxPlaytime: 300,
  system: { name: 'クトゥルフ神話TRPG', color: 'oklch(0.674 0.103 245)' },
  reviewCount: 12,
  avgRating: 4.4,
} satisfies NonNullable<EndedSessionView['scenario']>;

const view = {
  gameSessionId: sessionId,
  sessionName: '廃線ラストトレイン卓',
  sessionPhase: 'COMPLETED',
  completedAt: '2026-11-21T15:30:00Z',
  schedule: { date: '2026-11-22', durationMinutes: 310 },
  scenario,
  gm: { userId: 'gm', displayName: 'しおり', image: null },
  participants: [
    {
      userId: 'gm',
      nickname: 'しおり',
      image: null,
      participantType: 'KEEPER',
    },
    {
      userId: 'player',
      nickname: 'あかね',
      image: null,
      participantType: 'PLAYER',
    },
  ],
  viewerRole: 'PLAYER',
  currentUserId: 'player',
} satisfies EndedSessionView;

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => `/sessions/history/${sessionId}`,
  useSearchParams: () => new URLSearchParams(),
}));

const statFor = (label: string) => {
  const tile = screen.getByText(label, { selector: 'dt' }).parentElement;
  if (!tile) throw new Error(`${label}の数値の面が見つかりません`);
  return within(tile);
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-10T03:00:00Z'), toFake: ['Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('EndedSessionDetailContent', () => {
  it('完了した卓の見出し、役割、日本時間の完了日と3つの数値を表示する', () => {
    render(<EndedSessionDetailContent view={view} />);

    expect(
      screen.getByRole('heading', { level: 1, name: view.sessionName }),
    ).toBeVisible();
    expect(screen.getByText('完了', { exact: true })).toBeVisible();
    expect(screen.getByText(scenario.system.name)).toBeVisible();
    expect(screen.getByText('あなたはPL')).toBeVisible();
    expect(screen.getByText('11月22日に完了')).toBeVisible();

    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual(
      ['開催日', 'プレイ時間', '参加者'],
    );
    expect(statFor('開催日').getByText('11月22日（日）')).toBeVisible();
    expect(statFor('プレイ時間').getByText('5時間10分')).toBeVisible();
    expect(statFor('プレイ時間').getByText('想定 4〜5時間')).toBeVisible();
    expect(statFor('参加者').getByText('2人')).toBeVisible();
    expect(statFor('参加者').getByText('GM 1・PL 1')).toBeVisible();
  });

  it(
    '完了した日が今年でなければ年も表示し、今年かどうかは日本時間で決める',
    { meta: { criteria: ['sessions.history.detail.completed-date-year'] } },
    () => {
      // 日本時間では 2027年1月1日 0:30
      vi.setSystemTime(new Date('2026-12-31T15:30:00Z'));
      const { unmount } = render(
        <EndedSessionDetailContent
          view={{ ...view, completedAt: '2026-12-31T14:59:00Z' }}
        />,
      );
      expect(screen.getByText('2026年12月31日に完了')).toBeVisible();
      unmount();

      render(
        <EndedSessionDetailContent
          view={{ ...view, completedAt: '2026-12-31T15:00:00Z' }}
        />,
      );
      expect(screen.getByText('1月1日に完了')).toBeVisible();
    },
  );

  it('確定した日程があっても中止なら完了日とプレイ時間を表示しない', () => {
    render(
      <EndedSessionDetailContent
        view={{ ...view, sessionPhase: 'CANCELLED' }}
      />,
    );

    expect(screen.getByText('中止', { exact: true })).toBeVisible();
    expect(screen.queryByText('11月22日に完了')).not.toBeInTheDocument();
    expect(statFor('開催日').getByText('11月22日（日）')).toBeVisible();
    expect(statFor('プレイ時間').getByText('—', { exact: true })).toBeVisible();
  });

  it('作成だけした閲覧者に主催を表示し、履歴に無い項目や操作を出さない', () => {
    render(
      <EndedSessionDetailContent
        view={{ ...view, viewerRole: 'host', currentUserId: 'host' }}
      />,
    );

    expect(screen.getByText('あなたが主催')).toBeVisible();
    expect(screen.queryByText(/あなたは/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/振り返りメモ|^結果$|シナリオのレビュー|目次|GMメモ/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: /目次/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /編集|レビュー.*投稿/ }),
    ).not.toBeInTheDocument();
  });

  it('参加者に自分の印を付け、GM・シナリオ・通常の詳細へ案内する', () => {
    render(<EndedSessionDetailContent view={view} />);

    const heading = screen.getByRole('heading', {
      level: 2,
      name: 'いっしょに遊んだ人',
    });
    const section = heading.closest('section');
    if (!section) throw new Error('参加者のセクションが見つかりません');
    const companions = within(section);
    expect(companions.getAllByRole('listitem')).toHaveLength(2);
    expect(companions.getByText('あかね（あなた）')).toBeVisible();
    expect(companions.queryByText(/空き席|キャラシ/)).not.toBeInTheDocument();
    expect(companions.queryByRole('link')).not.toBeInTheDocument();

    expect(screen.getByRole('link', { name: /^GM\s*しおり$/ })).toHaveAttribute(
      'href',
      '/users/gm',
    );
    expect(
      screen.getByRole('link', { name: /^シナリオ\s*廃線ラストトレイン$/ }),
    ).toHaveAttribute('href', '/scenarios/scenario-1');

    const aside = within(
      screen.getByRole('complementary', { name: 'セッションの案内' }),
    );
    expect(aside.getByText('遊んだシナリオ')).toBeVisible();
    expect(
      aside.getByRole('link', { name: /廃線ラストトレイン/ }),
    ).toHaveAttribute('href', '/scenarios/scenario-1');
    expect(aside.getByText('レビュー 12件・平均 4.4')).toBeVisible();
    expect(
      aside.getByRole('link', { name: 'セッション詳細を開く' }),
    ).toHaveAttribute('href', `/sessions/${sessionId}`);
  });

  it('シナリオや開催日が無い場合も、無関係な閲覧者に通常の詳細へのリンクを表示する', () => {
    render(
      <EndedSessionDetailContent
        view={{
          ...view,
          sessionName: '',
          scenario: null,
          schedule: null,
          viewerRole: null,
          currentUserId: null,
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: '無題のセッション' }),
    ).toBeVisible();
    expect(screen.queryByText(/あなたは|あなたが主催/)).not.toBeInTheDocument();
    expect(screen.queryByText('遊んだシナリオ')).not.toBeInTheDocument();
    expect(statFor('開催日').getByText('—', { exact: true })).toBeVisible();
    expect(statFor('プレイ時間').getByText('—', { exact: true })).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'セッション詳細を開く' }),
    ).toHaveAttribute('href', `/sessions/${sessionId}`);
  });

  it('レビューが0件のシナリオにはレビュー未投稿の文言を出す', () => {
    render(
      <EndedSessionDetailContent
        view={{
          ...view,
          scenario: { ...scenario, reviewCount: 0, avgRating: null },
        }}
      />,
    );

    expect(screen.getByText('レビューはまだありません')).toBeVisible();
  });
});
