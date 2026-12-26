import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { mockSession, preparationSession } from '../../__mocks__/detailMocks';
import { cancelApplicationAction } from '../../actions';
import { SessionActionCard } from './SessionActionCard';

import { AuthPromptContext } from '@/components/blocks/AuthPrompt/authPromptContext';
import { err } from '@/types/result';

import type { SessionActionCardProps } from './SessionActionCard';

const pathname = '/sessions/01ARZ3NDEKTSV4RRFFQ69G5FAV';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('../../actions', () => ({
  applyToSessionAction: vi.fn(),
  cancelApplicationAction: vi.fn(),
  cancelSessionAction: vi.fn(),
  completeSessionAction: vi.fn(),
  updateSessionPhaseAction: vi.fn(),
  withdrawFromSessionAction: vi.fn(),
}));

const props = {
  session: mockSession,
  userRole: 'guest',
  currentUserId: '01HPLAYER000000000000000001',
} satisfies SessionActionCardProps;

describe('SessionActionCard', () => {
  it('募集状況を表示し、参加申請ボタンから既存のダイアログを開く', async () => {
    const user = userEvent.setup();
    render(<SessionActionCard {...props} />);

    const card = within(screen.getByRole('region', { name: '参加を申請する' }));
    expect(
      card.getByRole('heading', { level: 2, name: '参加を申請する' }),
    ).toBeVisible();
    expect(card.getByText('あと3人募集中')).toBeVisible();
    expect(
      card.getByText('募集内容をご確認のうえお申し込みください'),
    ).toBeVisible();
    await user.click(card.getByRole('button', { name: '参加申請' }));
    expect(
      await screen.findByRole('dialog', { name: 'セッションに参加申請' }),
    ).toBeVisible();
  });

  it('未ログインのゲストには元の詳細へ戻るログイン案内を開く', async () => {
    const user = userEvent.setup();
    const openAuthPrompt = vi.fn();
    render(
      <AuthPromptContext.Provider value={openAuthPrompt}>
        <SessionActionCard {...props} currentUserId={null} />
      </AuthPromptContext.Provider>,
    );

    await user.click(screen.getByRole('button', { name: '参加申請' }));
    expect(openAuthPrompt).toHaveBeenCalledWith({
      message: '参加申請にはログインが必要です。',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('満席の状態を知らせ、参加申請の導線も表示する', () => {
    render(
      <SessionActionCard
        {...props}
        session={{ ...mockSession, remainingSeatCount: 0 }}
      />,
    );

    expect(screen.getByText('満席')).toBeVisible();
    expect(screen.getByRole('button', { name: '参加申請' })).toBeEnabled();
  });

  it('承認待ちでは既存の確認ダイアログから参加申請を取り消す', async () => {
    const user = userEvent.setup();
    vi.mocked(cancelApplicationAction).mockResolvedValueOnce(
      err({ message: '取り消しに失敗しました' }),
    );
    render(
      <SessionActionCard
        {...props}
        userRole="participant"
        participantStatus="PENDING"
      />,
    );

    const card = within(screen.getByRole('region', { name: '承認待ち' }));
    expect(
      card.getByRole('heading', { level: 2, name: '承認待ち' }),
    ).toBeVisible();
    expect(card.getByText('参加申請の承認をお待ちください')).toBeVisible();
    await user.click(card.getByRole('button', { name: '申請取り消し' }));

    const dialog = within(
      await screen.findByRole('alertdialog', {
        name: '参加申請を取り消しますか？',
      }),
    );
    expect(cancelApplicationAction).not.toHaveBeenCalled();
    await user.click(dialog.getByRole('button', { name: '申請を取り消す' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      '取り消しに失敗しました',
    );
    expect(cancelApplicationAction).toHaveBeenCalledWith(
      mockSession.gameSessionId,
      {},
    );
  });

  it.each([
    {
      hasAvailabilitySubmission: false,
      description: 'スケジュールを提出してください',
      linkName: 'スケジュールを提出',
    },
    {
      hasAvailabilitySubmission: true,
      description: 'スケジュールは提出済みです。日程の確定をお待ちください',
      linkName: 'スケジュールを更新',
    },
  ])('$linkNameを案内し、辞退ダイアログを開ける', async ({
    hasAvailabilitySubmission,
    description,
    linkName,
  }) => {
    const user = userEvent.setup();
    render(
      <SessionActionCard
        {...props}
        userRole="participant"
        participantStatus="CONFIRMED"
        hasAvailabilitySubmission={hasAvailabilitySubmission}
      />,
    );

    const card = within(
      screen.getByRole('region', { name: '参加中のセッション' }),
    );
    expect(
      card.getByRole('heading', { level: 2, name: '参加中のセッション' }),
    ).toBeVisible();
    expect(card.getByText(description)).toBeVisible();
    expect(card.getByRole('link', { name: linkName })).toHaveAttribute(
      'href',
      expect.stringContaining(
        `/sessions/${mockSession.gameSessionId}/schedule/availability`,
      ),
    );
    await user.click(card.getByRole('button', { name: '辞退する' }));
    expect(
      await screen.findByRole('dialog', {
        name: 'セッションから辞退しますか？',
      }),
    ).toBeVisible();
  });

  it('日程確定後は開催を案内し、辞退だけを表示する', () => {
    render(
      <SessionActionCard
        {...props}
        session={preparationSession}
        userRole="participant"
        participantStatus="CONFIRMED"
      />,
    );

    const card = within(
      screen.getByRole('region', { name: '参加中のセッション' }),
    );
    expect(card.getByText('開催をお待ちください')).toBeVisible();
    expect(card.queryByRole('link')).not.toBeInTheDocument();
    expect(card.getByRole('button', { name: '辞退する' })).toBeEnabled();
  });

  it('主催者・操作のないゲストには表示しない', () => {
    const { rerender } = render(
      <SessionActionCard {...props} userRole="manager" />,
    );
    expect(screen.queryByRole('region')).not.toBeInTheDocument();

    rerender(<SessionActionCard {...props} session={preparationSession} />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});
