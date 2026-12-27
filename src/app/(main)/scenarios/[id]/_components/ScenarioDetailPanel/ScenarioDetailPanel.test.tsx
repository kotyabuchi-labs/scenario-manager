import {
  act,
  render as renderComponent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import {
  getScenarioDetailSections,
  SCENARIO_DETAIL_SECTION_IDS,
} from '../../sections';
import {
  reviewFixture,
  reviewPageOf,
  scenarioFixture,
  sessionFixtures,
  videoFixture,
} from './fixtures';
import {
  ScenarioDetailPanel,
  type ScenarioDetailPanelProps,
} from './ScenarioDetailPanel';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { AuthPromptContext } from '@/components/blocks/AuthPrompt/authPromptContext';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { TwoPaneStateContext } from '@/components/blocks/TwoPaneLayout';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { ok } from '@/types/result';

vi.mock('../../actions');
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));

const render = (ui: Parameters<typeof renderComponent>[0]) => {
  const QueryWrapper = createQueryTestWrapper({
    queryClient: createTestQueryClient(),
  });
  return renderComponent(ui, {
    wrapper: ({ children }) => (
      <QueryWrapper>
        <JotaiProvider>
          <SystemMessage />
          {children}
        </JotaiProvider>
      </QueryWrapper>
    ),
  });
};

const defaultProps: ScenarioDetailPanelProps = {
  scenario: scenarioFixture,
  sections: getScenarioDetailSections(scenarioFixture),
  nextSession: null,
  playedCount: 0,
  isFavorite: false,
  isPlayed: false,
  hasOwnReview: false,
  now: '2026-12-01T00:00:00.000Z',
  onSetFavorite: async () => ok(undefined),
  onTogglePlayed: async () => ok(undefined),
  sessions: [],
  videos: [],
  reviewPage: reviewPageOf([]),
  isLoggedIn: true,
  canEdit: false,
};

// 通信境界のコールバックだけを制御し、表示部品は実物で確認する。
describe('ScenarioDetailPanel', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it(
    '直開きではフォーカスを維持し、画面内で詳細を開くと見出しへ移す',
    {
      meta: {
        criteria: ['scenarios.detail.display.focus-title-in-app#switch'],
      },
    },
    async () => {
      const paneState = { isDetailOpen: true, isListVisible: true };
      const showDetail = (openedInApp: boolean, scenario = scenarioFixture) => (
        <TwoPaneStateContext value={{ ...paneState, openedInApp }}>
          <ScenarioDetailPanel {...defaultProps} scenario={scenario} />
        </TwoPaneStateContext>
      );
      const { rerender } = render(showDetail(false));
      const heading = screen.getByRole('heading', {
        level: 1,
        name: scenarioFixture.name,
      });

      expect(heading).toHaveAttribute('tabindex', '-1');
      await act(async () => {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve()),
        );
      });
      expect(heading).not.toHaveFocus();

      rerender(showDetail(true));
      await waitFor(() => expect(heading).toHaveFocus());

      const nextScenario = {
        ...scenarioFixture,
        scenarioId: 'scn_02',
        name: '次のシナリオ',
      };
      rerender(showDetail(true, nextScenario));

      const nextHeading = screen.getByRole('heading', {
        level: 1,
        name: nextScenario.name,
      });
      await waitFor(() => expect(nextHeading).toHaveFocus());
    },
  );

  it('未ログイン時のセッション作成導線はシナリオ指定を保持して認証案内を開く', async () => {
    const openAuthPrompt = vi.fn();
    const user = userEvent.setup();
    render(
      <AuthPromptContext value={openAuthPrompt}>
        <ScenarioDetailPanel {...defaultProps} isLoggedIn={false} />
      </AuthPromptContext>,
    );

    for (const link of screen.getAllByRole('link', {
      name: /このシナリオで募集する|セッションを作成する/,
    })) {
      await user.click(link);
    }
    expect(openAuthPrompt).toHaveBeenCalledTimes(2);
    expect(openAuthPrompt).toHaveBeenCalledWith({
      message: 'セッションを作成するにはログインが必要です。',
      returnTo: '/sessions/new?scenarioId=scn_01',
    });
  });

  it('関連データがない場合は各セクションの空状態を表示する', () => {
    render(<ScenarioDetailPanel {...defaultProps} />);
    const sessions = screen.getByRole('region', { name: '関連セッション' });
    const videos = screen.getByRole('region', { name: 'プレイ動画' });
    expect(sessions).toHaveAttribute(
      'id',
      SCENARIO_DETAIL_SECTION_IDS.sessions,
    );
    expect(videos).toHaveAttribute('id', SCENARIO_DETAIL_SECTION_IDS.videos);
    expect(
      within(sessions).getByRole('heading', {
        level: 2,
        name: '関連セッション',
      }),
    ).toBeInTheDocument();
    expect(
      within(sessions).getByRole('link', { name: 'セッションを作成する' }),
    ).toHaveAttribute('href', '/sessions/new?scenarioId=scn_01');
    expect(
      within(videos).getByRole('heading', { level: 2, name: 'プレイ動画' }),
    ).toBeInTheDocument();
    expect(
      within(videos).getByText('まだプレイ動画がありません'),
    ).toBeInTheDocument();
    const reviews = screen.getByRole('region', { name: 'レビュー' });
    const reviewHeading = within(reviews).getByRole('heading', {
      level: 2,
      name: 'レビュー',
    });
    expect(reviews).toHaveAttribute('id', SCENARIO_DETAIL_SECTION_IDS.reviews);
    expect(reviews).toHaveAttribute('aria-labelledby', reviewHeading.id);
    expect(
      within(reviews).getByText(
        'まだレビューがありません。最初の感想を書いてみませんか？',
      ),
    ).toBeInTheDocument();
  });

  it('関連セッションの各行をリンクにし、日程未定と過去の日程を表示する', () => {
    render(
      <ScenarioDetailPanel
        {...defaultProps}
        sessions={[
          {
            gameSessionId: 'session_01',
            sessionName: '週末の探索会',
            sessionPhase: 'RECRUITING',
            keeper: null,
            participantCount: 0,
            maxParticipantCount: null,
            schedule: null,
          },
          ...sessionFixtures.filter(
            ({ sessionPhase }) => sessionPhase === 'COMPLETED',
          ),
        ]}
      />,
    );
    const sessions = within(
      screen.getByRole('region', { name: '関連セッション' }),
    );
    const unscheduled = sessions.getByRole('link', { name: /週末の探索会/ });
    expect(unscheduled).toHaveAttribute('href', '/sessions/session_01');
    expect(within(unscheduled).getByText('未定')).toBeInTheDocument();
    expect(within(unscheduled).getByText('0人参加')).toBeInTheDocument();
    expect(unscheduled).not.toHaveTextContent('GM:');
    const past = sessions.getByRole('link', { name: /週末しっとり卓/ });
    expect(past).toHaveAttribute('href', '/sessions/gs_02');
    expect(
      within(past).getByText('GM: もふもふ ・ 4人参加'),
    ).toBeInTheDocument();
    expect(sessions.getAllByRole('link')).toEqual([unscheduled, past]);
  });

  it('自分のレビューは非表示にできず、他の人のレビューは投稿者名つきの操作で非表示にできる', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ScenarioDetailPanel
        {...defaultProps}
        currentUserId="u1"
        reviewPage={reviewPageOf([reviewFixture])}
      />,
    );
    expect(
      screen.queryByRole('button', { name: /非表示/ }),
    ).not.toBeInTheDocument();
    rerender(
      <ScenarioDetailPanel
        {...defaultProps}
        currentUserId="u2"
        reviewPage={reviewPageOf([reviewFixture])}
      />,
    );
    await user.click(
      screen.getByRole('button', { name: 'はるかさんのレビューを非表示' }),
    );
    expect(
      screen.queryByText('探索と会話を楽しめました。'),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('checkbox', { name: '非表示コメントを表示' }),
    );
    expect(screen.getByText('このコメントは非表示中です')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'はるかさんのレビューを再表示' }),
    );
    expect(screen.getByText('探索と会話を楽しめました。')).toBeInTheDocument();
  });

  it('ネタバレでない動画は最初から開ける', () => {
    render(
      <ScenarioDetailPanel
        {...defaultProps}
        videos={[{ ...videoFixture, spoiler: false }]}
      />,
    );
    expect(
      screen.getByRole('link', {
        name: 'YouTube動画を開く（はるかの投稿、1件目）',
      }),
    ).toHaveAttribute('href', videoFixture.videoUrl);
    expect(
      screen.queryByRole('checkbox', { name: 'ネタバレ表示' }),
    ).not.toBeInTheDocument();
  });

  it('レビューのネタバレ本文は操作するまで隠す', async () => {
    const user = userEvent.setup();
    render(
      <ScenarioDetailPanel
        {...defaultProps}
        reviewPage={reviewPageOf([reviewFixture])}
      />,
    );
    expect(screen.getByText('探索と会話を楽しめました。')).toBeInTheDocument();
    expect(
      screen.queryByText('失踪事件の真相に驚きました。'),
    ).not.toBeInTheDocument();
    const reviews = within(screen.getByRole('region', { name: 'レビュー' }));
    expect(reviews.getByRole('img', { name: '評価 5 / 5' })).toBeVisible();
    expect(reviews.getByText('ネタバレを含むため隠しています')).toBeVisible();
    const reveal = reviews.getByRole('button', { name: /^表示する$/ });
    await user.click(reveal);

    expect(reviews.getByText('失踪事件の真相に驚きました。')).toHaveFocus();
    expect(reveal).not.toBeInTheDocument();
  });

  it('ネタバレ動画のサムネイルを個別に表示し、一括スイッチで隠せる', async () => {
    const user = userEvent.setup();
    render(<ScenarioDetailPanel {...defaultProps} videos={[videoFixture]} />);
    const thumbnailLabel = 'YouTube動画を開く（はるかの投稿、1件目）';
    expect(
      screen.queryByRole('link', { name: thumbnailLabel }),
    ).not.toBeInTheDocument();
    const toggle = screen.getByRole('checkbox', { name: 'ネタバレ表示' });
    expect(toggle).not.toBeChecked();
    await user.click(
      screen.getByRole('button', {
        name: 'ネタバレ表示（はるかの投稿、1件目）',
      }),
    );
    expect(screen.getByRole('link', { name: thumbnailLabel })).toHaveAttribute(
      'href',
      videoFixture.videoUrl,
    );
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(
      screen.queryByRole('link', { name: thumbnailLabel }),
    ).not.toBeInTheDocument();
  });

  it('概要とタグがない場合は区画と目次の項目を表示しない', async () => {
    const scenario = { ...scenarioFixture, description: null, tags: [] };
    const user = userEvent.setup();
    render(
      <ScenarioDetailPanel
        {...defaultProps}
        scenario={scenario}
        sections={getScenarioDetailSections(scenario)}
      />,
    );

    const article = within(screen.getByRole('article'));
    expect(
      article.queryByRole('region', { name: '概要' }),
    ).not.toBeInTheDocument();
    expect(
      article.queryByRole('region', { name: 'タグ' }),
    ).not.toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: '目次' });
    const asideToc = within(screen.getByRole('navigation', { name: '目次' }));
    expect(asideToc.getByRole('link', { name: '基本情報' })).toHaveAttribute(
      'href',
      '#info',
    );
    expect(
      asideToc.queryByRole('link', { name: '概要' }),
    ).not.toBeInTheDocument();
    expect(
      asideToc.queryByRole('link', { name: 'タグ' }),
    ).not.toBeInTheDocument();
    await user.click(trigger);
    const drawer = within(await screen.findByRole('dialog', { name: '目次' }));
    expect(drawer.getByRole('link', { name: '基本情報' })).toHaveAttribute(
      'href',
      '#info',
    );
    expect(
      drawer.queryByRole('link', { name: '概要' }),
    ).not.toBeInTheDocument();
    expect(
      drawer.queryByRole('link', { name: 'タグ' }),
    ).not.toBeInTheDocument();
  });

  it('登録の月と日付は、DB の時差の無い日時を UTC として、日本時間の日付で出す', () => {
    vi.stubEnv('TZ', 'Asia/Tokyo');
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });

    render(
      <ScenarioDetailPanel
        {...defaultProps}
        scenario={{ ...scenarioFixture, createdAt: '2025-10-31T16:11:00' }}
      />,
    );

    expect(screen.getByText('2025年11月')).toBeVisible();
    expect(screen.getByText('2025年11月1日')).toBeVisible();
  });
});
