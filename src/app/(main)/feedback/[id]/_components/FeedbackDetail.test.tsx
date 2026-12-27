import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockFeedbackDetail } from '../../__mocks__/feedbackDetailMocks';
import { updateStatusAction } from '../../actions';
import { FeedbackDetail } from './FeedbackDetail';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { err, ok } from '@/types/result';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../../actions', () => ({ updateStatusAction: vi.fn() }));
vi.mock('../../hooks/useVoteToggle', () => ({
  useVoteToggle: () => ({
    hasVoted: false,
    voteCount: 0,
    isPending: false,
    toggle: vi.fn(),
  }),
}));
vi.mock('./ActionSection', () => ({ ActionSection: () => null }));
vi.mock('./CommentSection', () => ({ CommentSection: () => null }));

const feedback = {
  ...mockFeedbackDetail,
  priority: null,
  adminNote: '確認済み',
};

const detail = (isModerator: boolean, data = mockFeedbackDetail) => (
  <FeedbackDetail
    feedback={data}
    isAuthor={false}
    isLoggedIn
    isModerator={isModerator}
    listQuery=""
  />
);

const getAdminSection = () =>
  screen.getByRole('region', { name: '管理者設定' });
const getCurrentStep = () =>
  within(screen.getByRole('region', { name: '対応の状況' })).getByRole(
    'listitem',
    { current: 'step' },
  );

const APP_VERSION = '5e895ce0123456789abcdef0123456789abcdef0';

describe('送ったときの情報', () => {
  const renderContext = (context: Partial<typeof mockFeedbackDetail>) => {
    render(detail(true, { ...mockFeedbackDetail, ...context }));
    return within(getAdminSection());
  };
  const getValue = (
    admin: ReturnType<typeof renderContext>,
    label: 'ページ' | 'ブラウザ' | 'コミット',
  ) => {
    const value = admin.getByText(label, { selector: 'dt' }).nextElementSibling;
    if (!(value instanceof HTMLElement)) throw new Error(`${label}の値がない`);
    return value;
  };

  it(
    '運営には、送ったときのページの URL とブラウザの情報を表示する',
    { meta: { criteria: ['feedback.admin.context'] } },
    () => {
      const pageUrl = 'https://example.com/recruitments?q=%E5%A4%9C';
      const browserInfo = 'Mozilla/5.0 Chrome/143.0.0.0 | 1920x1080';
      const admin = renderContext({ pageUrl, browserInfo });

      const link = within(getValue(admin, 'ページ')).getByRole('link', {
        name: `${pageUrl}（別タブで開く）`,
      });
      expect(link).toHaveTextContent(pageUrl);
      expect(link).toHaveAttribute('href', pageUrl);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(getValue(admin, 'ブラウザ')).toHaveTextContent(browserInfo);
    },
  );

  it.each([
    'javascript:alert(1)',
    'data:text/html,<p>x</p>',
    '/recruitments',
  ])('ページが %s のときは、リンクにせず文字だけを表示する', (pageUrl) => {
    const page = getValue(renderContext({ pageUrl }), 'ページ');

    expect(page).toHaveTextContent(pageUrl);
    expect(within(page).queryByRole('link')).not.toBeInTheDocument();
  });

  it('ページとブラウザの記録が無いときは「不明」と表示する', () => {
    const admin = renderContext({ pageUrl: null, browserInfo: null });

    expect(getValue(admin, 'ページ')).toHaveTextContent(/^不明$/);
    expect(getValue(admin, 'ブラウザ')).toHaveTextContent(/^不明$/);
  });

  it(
    'コミット ID の先頭7文字を、GitHub のコミットを開くリンクとして表示する',
    { meta: { criteria: ['feedback.admin.app-version'] } },
    () => {
      const commit = getValue(
        renderContext({ appVersion: APP_VERSION }),
        'コミット',
      );

      const link = within(commit).getByRole('link', {
        name: '5e895ce（別タブで開く）',
      });
      expect(commit).toHaveTextContent(/^5e895ce$/);
      expect(link).toHaveAttribute(
        'href',
        `https://github.com/kotyabuchi-labs/scenario-manager/commit/${APP_VERSION}`,
      );
    },
  );

  it(
    'コミット ID の記録が無い投稿では「不明」と表示する',
    { meta: { criteria: ['feedback.admin.app-version-unknown'] } },
    () => {
      const commit = getValue(renderContext({ appVersion: null }), 'コミット');

      expect(commit).toHaveTextContent(/^不明$/);
      expect(within(commit).queryByRole('link')).not.toBeInTheDocument();
    },
  );
});

describe('フィードバック詳細のスクリーンショット', () => {
  it('添付があれば画像とリンクを表示する', () => {
    const screenshotUrl =
      '/api/feedback/screenshots/feedback-screenshots/report.png';
    render(detail(false, { ...mockFeedbackDetail, screenshotUrl }));

    const link = screen.getByRole('link', {
      name: 'スクリーンショットを新しいタブで開く',
    });
    expect(link).toHaveAttribute('href', screenshotUrl);
    expect(
      within(link).getByAltText('添付されたスクリーンショット'),
    ).toBeVisible();
  });

  it('添付がなければ画像とリンクを表示しない', () => {
    render(detail(false, { ...mockFeedbackDetail, screenshotUrl: null }));

    expect(
      screen.queryByAltText('添付されたスクリーンショット'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', {
        name: 'スクリーンショットを新しいタブで開く',
      }),
    ).not.toBeInTheDocument();
  });
});

describe('フィードバック詳細の管理者設定', () => {
  beforeEach(() => {
    vi.mocked(updateStatusAction).mockReset();
  });

  it('対応の状況は全員に表示し、管理者設定は運営だけに表示する', () => {
    const { rerender } = render(detail(false));
    expect(screen.getByRole('region', { name: '対応の状況' })).toBeVisible();
    expect(
      screen.queryByRole('region', { name: '管理者設定' }),
    ).not.toBeInTheDocument();

    rerender(detail(true));
    expect(getAdminSection()).toBeVisible();
    expect(
      within(getAdminSection()).queryByRole('button', {
        name: '他の投稿と統合する',
      }),
    ).not.toBeInTheDocument();
  });

  it('保存中は表示を即時更新し、フォーカスを保って二重保存を防ぐ', async () => {
    const user = userEvent.setup();
    const response =
      Promise.withResolvers<Awaited<ReturnType<typeof updateStatusAction>>>();
    vi.mocked(updateStatusAction).mockReturnValue(response.promise);
    const { rerender } = render(detail(true, feedback));
    const admin = within(getAdminSection());
    const status = admin.getByRole('radio', { name: /^対応中$/ });
    const priority = admin.getByRole('radio', { name: /^緊急$/ });
    const note = admin.getByRole('textbox', { name: '運営メモ（非公開）' });
    const save = admin.getByRole('button', { name: /^保存$/ });

    await user.click(status);
    await user.click(priority);
    await user.clear(note);
    await user.click(save);

    await waitFor(() => expect(getCurrentStep()).toHaveTextContent('対応中'));
    expect(save).toHaveFocus();
    expect(save).not.toBeDisabled();
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(status).not.toBeDisabled();
    expect(priority).not.toBeDisabled();
    expect(note).not.toBeDisabled();
    await user.click(save);
    expect(updateStatusAction).toHaveBeenCalledTimes(1);
    expect(screen.getByText('優先度 緊急')).toBeVisible();
    expect(updateStatusAction).toHaveBeenCalledWith(
      feedback.feedbackId,
      'IN_PROGRESS',
      'CRITICAL',
      '',
    );
    await user.type(note, '次のメモ');

    // Server Action による再検証後のサーバーの値を反映する。
    rerender(
      detail(true, {
        ...feedback,
        status: 'IN_PROGRESS',
        priority: 'CRITICAL',
        adminNote: '',
        statusHistory: [
          ...feedback.statusHistory,
          { status: 'IN_PROGRESS', changedAt: '2026-11-30T01:00:00Z' },
        ],
      }),
    );
    response.resolve(ok(undefined));
    expect(await admin.findByText('保存しました')).toHaveAttribute(
      'aria-live',
      'polite',
    );
    expect(getCurrentStep()).toHaveTextContent('対応中');
    expect(note).toHaveValue('次のメモ');
  });

  it(
    '保存に失敗しても応答が返らなくても、通知し、表示とフォームを保存前に戻す',
    {
      meta: {
        criteria: ['feedback.error.admin-save-failed-named#no-response'],
      },
    },
    async () => {
      await createForEachCase({
        setUp: () => undefined,
        tearDown: () => undefined,
      })(['server-failed', 'no-response'] as const, async (failure) => {
        const user = userEvent.setup();
        const action = vi.mocked(updateStatusAction);
        if (failure === 'no-response') {
          action.mockRejectedValueOnce(new Error('network'));
        } else {
          action.mockResolvedValueOnce(err({ message: '更新に失敗' }));
        }
        render(detail(true, feedback));
        const admin = within(getAdminSection());
        const note = admin.getByRole('textbox', { name: '運営メモ（非公開）' });

        await user.click(admin.getByRole('radio', { name: /^対応中$/ }));
        await user.click(admin.getByRole('radio', { name: /^緊急$/ }));
        await user.clear(note);
        await user.type(note, '保存に失敗するメモ');
        await user.click(admin.getByRole('button', { name: /^保存$/ }));

        expect(
          await admin.findByText('管理者設定を保存できませんでした'),
        ).toHaveAttribute('aria-live', 'polite');
        expect(admin.queryByText('保存しました')).not.toBeInTheDocument();
        await waitFor(() =>
          expect(getCurrentStep()).toHaveTextContent('対応予定'),
        );
        expect(
          admin.getByRole('radio', { name: /^対応予定$/ }),
        ).toHaveAttribute('aria-checked', 'true');
        expect(admin.getByRole('radio', { name: /^未設定$/ })).toHaveAttribute(
          'aria-checked',
          'true',
        );
        expect(note).toHaveValue('確認済み');
      });
    },
  );
});
