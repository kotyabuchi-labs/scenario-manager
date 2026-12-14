import {
  act,
  render as renderComponent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getScenarioDetailSections,
  SCENARIO_DETAIL_SECTION_IDS,
} from '../../sections';
import {
  reviewFixture,
  reviewFixtures,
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
  now: '2026-12-01T00:00:00.000Z',
  onSetFavorite: async () => {},
  onTogglePlayed: async () => {},
  sessions: [],
  videos: [],
  reviews: [],
  reviewTotalCount: 0,
  isLoggedIn: true,
};

// 通信境界のコールバックだけを制御し、表示部品は実物で確認する。
describe('ScenarioDetailPanel', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('シナリオ名と各区画の見出しを本文の順に表示する', () => {
    render(<ScenarioDetailPanel {...defaultProps} />);

    expect(
      screen.getByRole('heading', { level: 1, name: scenarioFixture.name }),
    ).toBeInTheDocument();
    const article = within(screen.getByRole('article'));
    const headings = [
      '概要',
      '基本情報',
      'タグ',
      'レビュー',
      '関連セッション',
      'プレイ動画',
    ];
    expect(
      article
        .getAllByRole('heading', { level: 2 })
        .map(({ textContent }) => textContent),
    ).toEqual(headings);
    for (const name of headings) {
      const heading = article.getByRole('heading', { level: 2, name });
      expect(article.getByRole('region', { name })).toHaveAttribute(
        'aria-labelledby',
        heading.id,
      );
    }

    expect(
      screen.getByRole('link', { name: 'このシナリオで募集する' }),
    ).toHaveAttribute('href', '/sessions/new?scenarioId=scn_01');
  });

  it('閉じる・戻る操作を表示しない', () => {
    render(<ScenarioDetailPanel {...defaultProps} />);

    for (const name of ['閉じる', 'シナリオ一覧に戻る']) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('直開きではフォーカスを維持し、画面内で詳細を開くと見出しへ移す', async () => {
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
  });

  it('未ログイン時はログイン案内を開き、お気に入り更新は実行しない', async () => {
    const onSetFavorite = vi.fn(async () => {});
    const openAuthPrompt = vi.fn();
    const user = userEvent.setup();
    render(
      <AuthPromptContext value={openAuthPrompt}>
        <ScenarioDetailPanel
          {...defaultProps}
          isLoggedIn={false}
          onSetFavorite={onSetFavorite}
        />
      </AuthPromptContext>,
    );
    const button = screen.getByRole('button', { name: 'お気に入り' });
    expect(button).toHaveAttribute('aria-disabled', 'false');
    await user.click(button);
    expect(openAuthPrompt).toHaveBeenCalledWith({
      message: 'お気に入りに追加するにはログインが必要です。',
    });
    expect(onSetFavorite).not.toHaveBeenCalled();
  });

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

  it('未ログインでプレイ済みを押すとログイン案内を開く', async () => {
    const onTogglePlayed = vi.fn(async () => {});
    const openAuthPrompt = vi.fn();
    const user = userEvent.setup();
    render(
      <AuthPromptContext value={openAuthPrompt}>
        <ScenarioDetailPanel
          {...defaultProps}
          isLoggedIn={false}
          onTogglePlayed={onTogglePlayed}
        />
      </AuthPromptContext>,
    );

    await user.click(screen.getByRole('button', { name: 'プレイ済み' }));
    expect(openAuthPrompt).toHaveBeenCalledWith({
      message: 'プレイ済みにするにはログインが必要です。',
    });
    expect(onTogglePlayed).not.toHaveBeenCalled();
  });

  it('プレイ済みをすぐに切り替え、更新に失敗したら元に戻す', async () => {
    const request = Promise.withResolvers<void>();
    const onTogglePlayed = vi.fn(() => request.promise);
    const user = userEvent.setup();
    render(
      <ScenarioDetailPanel {...defaultProps} onTogglePlayed={onTogglePlayed} />,
    );
    const button = screen.getByRole('button', { name: 'プレイ済み' });

    expect(button).toHaveAttribute('aria-pressed', 'false');
    await user.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(onTogglePlayed).toHaveBeenCalledTimes(1);

    await act(async () => request.reject(new Error('Network unavailable')));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'プレイ済みの更新に失敗しました。もう一度お試しください。',
    );
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveAttribute('aria-disabled', 'false');
  });

  it.each([
    false,
    true,
  ])('初期お気に入り=%sから即座に表示を切り替え、処理中の重複操作を防ぐ', async (initialFavorite) => {
    const request = Promise.withResolvers<void>();
    const onSetFavorite = vi.fn(() => request.promise);
    const props = {
      ...defaultProps,
      isFavorite: initialFavorite,
      onSetFavorite,
    };
    const { rerender } = render(<ScenarioDetailPanel {...props} />);
    const user = userEvent.setup();
    const button = screen.getByRole('button', { name: 'お気に入り' });

    await user.click(button);
    expect(button).toHaveAttribute('aria-pressed', String(!initialFavorite));
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('aria-busy', 'true');
    await user.click(button);
    expect(onSetFavorite).toHaveBeenCalledExactlyOnceWith(!initialFavorite);

    await act(async () => {
      // サーバーの再検証で確定値がpropsへ返る契約を再現する。
      rerender(
        <ScenarioDetailPanel {...props} isFavorite={!initialFavorite} />,
      );
      request.resolve();
    });
    await waitFor(() =>
      expect(button).toHaveAttribute('aria-disabled', 'false'),
    );
    expect(button).toHaveAttribute('aria-pressed', String(!initialFavorite));
  });

  it.each([
    false,
    true,
  ])('お気に入り=%sで失敗した場合は表示を戻し、再試行できる', async (initialFavorite) => {
    const request = Promise.withResolvers<void>();
    const onSetFavorite = vi
      .fn<(isFavorite: boolean) => Promise<void>>()
      .mockReturnValueOnce(request.promise)
      .mockResolvedValue(undefined);
    render(
      <ScenarioDetailPanel
        {...defaultProps}
        isFavorite={initialFavorite}
        onSetFavorite={onSetFavorite}
      />,
    );
    const user = userEvent.setup();
    const button = screen.getByRole('button', { name: 'お気に入り' });
    await user.click(button);
    expect(button).toHaveAttribute('aria-pressed', String(!initialFavorite));

    await act(async () => request.reject(new Error('Network unavailable')));
    expect(
      await screen.findByText('お気に入りを保存できませんでした'),
    ).toBeVisible();
    expect(button).toHaveAttribute('aria-pressed', String(initialFavorite));
    expect(button).toHaveAttribute('aria-disabled', 'false');
    await user.click(button);
    await waitFor(() =>
      expect(button).toHaveAttribute('aria-disabled', 'false'),
    );
    expect(onSetFavorite).toHaveBeenCalledTimes(2);
    expect(onSetFavorite).toHaveBeenLastCalledWith(!initialFavorite);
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
        'まだレビューがありません。プレイしたら感想を書いてみましょう！',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '動画を登録する' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'レビューを書く' }),
    ).not.toBeInTheDocument();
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

  it('自分のレビューには操作を出さず、他の人のレビューは投稿者名つきの操作で非表示にできる', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ScenarioDetailPanel
        {...defaultProps}
        currentUserId="u1"
        reviews={[reviewFixture]}
        reviewTotalCount={1}
      />,
    );
    // 編集の画面はまだ無いので、押しても何も起きない「編集」は出さない
    expect(
      screen.queryByRole('button', { name: /編集/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /非表示/ }),
    ).not.toBeInTheDocument();
    rerender(
      <ScenarioDetailPanel
        {...defaultProps}
        currentUserId="u2"
        reviews={[reviewFixture]}
        reviewTotalCount={1}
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

  it('レビューを評価の低い順に並べ替えられる', async () => {
    const user = userEvent.setup();
    render(
      <ScenarioDetailPanel
        {...defaultProps}
        reviews={reviewFixtures}
        reviewTotalCount={reviewFixtures.length}
      />,
    );
    const reviews = within(screen.getByRole('region', { name: 'レビュー' }));
    expect(
      reviews.getAllByRole('link').map((link) => link.textContent),
    ).toEqual(['レン', 'もふもふ']);

    await user.click(
      reviews.getByRole('combobox', { name: 'コメントの並び順' }),
    );
    await user.click(await screen.findByRole('option', { name: '低評価順' }));
    expect(
      reviews.getAllByRole('link').map((link) => link.textContent),
    ).toEqual(['もふもふ', 'レン']);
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

  it('プレイ済みでは投稿導線を表示し、ネタバレ本文は操作するまで隠す', async () => {
    const user = userEvent.setup();
    render(
      <ScenarioDetailPanel
        {...defaultProps}
        isPlayed
        reviews={[reviewFixture]}
        reviewTotalCount={1}
      />,
    );
    expect(
      screen.getByRole('button', { name: '動画を登録する' }),
    ).toBeInTheDocument();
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

  it('サーバーから渡された時刻で開催予定と過去の日程を判定する', () => {
    const props = { ...defaultProps, sessions: sessionFixtures };
    const { rerender } = render(<ScenarioDetailPanel {...props} />);
    const sessions = within(
      screen.getByRole('region', { name: '関連セッション' }),
    );
    const name = /海辺で過ごす、ゆるやかな時間/;
    const session = within(sessions.getByRole('link', { name }));

    expect(session.getByText(/開催予定/)).toBeInTheDocument();
    expect(session.getByText(/20:00〜/)).toBeInTheDocument();

    rerender(<ScenarioDetailPanel {...props} now="2027-06-16T00:00:00.000Z" />);

    expect(session.queryByText(/開催予定/)).not.toBeInTheDocument();
    expect(session.getByText(/2人参加/)).toBeInTheDocument();
  });

  it('次回の日程がある場合は右列に次回の開催を表示する', () => {
    const nextSession = sessionFixtures[0] ?? null;
    render(<ScenarioDetailPanel {...defaultProps} nextSession={nextSession} />);

    const next = within(screen.getByRole('region', { name: '次回の開催' }));
    expect(next.getByRole('link')).toHaveAttribute('href', '/sessions/gs_01');
  });
});
