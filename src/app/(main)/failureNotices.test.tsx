import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { toggleVoteAction } from './feedback/actions';
import { useVoteToggle } from './feedback/hooks/useVoteToggle';
import { groupedNotifications } from './notifications/__mocks__/notificationMocks';
import { useNotificationRead } from './notifications/_components/NotificationsContent/useNotificationRead';
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from './notifications/actions';
import { notificationKeys } from './notifications/notificationQueries';
import { RequestCharacterSheetsButton } from './sessions/[id]/_components/ParticipantsSection/RequestCharacterSheetsButton';
import { requestCharacterSheetsAction } from './sessions/[id]/actions';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { logout } from '@/app/(auth)/logout/actions';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt/AuthPromptProvider';
import { useSummaryRead } from '@/components/blocks/NotificationBell/useSummaryRead';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { useLogout } from '@/hooks/useLogout';
import { usePreferenceToggle } from '@/hooks/usePreferenceToggle';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { err } from '@/types/result';

vi.mock('./feedback/actions');
vi.mock('./notifications/actions');
vi.mock('./sessions/[id]/actions');
vi.mock('@/app/(auth)/logout/actions');
vi.mock('@/context', () => ({ useAuth: () => ({ isAuthenticated: true }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn() }),
}));

const onToggle = vi.fn();
const OTHER_FAILURE = 'ほかの操作の失敗';

const Press = ({ onPress }: { onPress: () => void }) => (
  <button type="button" onClick={onPress}>
    操作する
  </button>
);
const Preference = () => (
  <Press
    onPress={
      usePreferenceToggle({
        operation: 'favorite:scenario-1',
        value: false,
        onToggle,
        onSaved: vi.fn(),
        errorMessage: '失敗しました',
        isLoggedIn: true,
        loginMessage: '',
      }).toggle
    }
  />
);
const Vote = () => (
  <Press onPress={useVoteToggle('feedback-1', false, 0).toggle} />
);
const Logout = () => <Press onPress={useLogout().handleLogout} />;

const [unread] = groupedNotifications.filter(({ is_read }) => !is_read);
if (!unread) throw new Error('未読の通知がありません');
const ReadOne = () => {
  const { markOneRead } = useNotificationRead([unread]);
  return <Press onPress={() => markOneRead(unread)} />;
};
const ReadAllInPanel = () => <Press onPress={useSummaryRead().markAllRead} />;

const setUp = () => {
  vi.resetAllMocks();
};
beforeEach(setUp);
const forEachCase = createForEachCase({ setUp, tearDown: () => {} });

const operations = [
  { name: 'お気に入り・プレイ済み', ui: <Preference />, action: onToggle },
  { name: '投票', ui: <Vote />, action: vi.mocked(toggleVoteAction) },
  { name: 'ログアウト', ui: <Logout />, action: vi.mocked(logout) },
  {
    name: '通知を既読にする',
    ui: <ReadOne />,
    action: vi.mocked(markNotificationReadAction),
  },
  {
    name: 'ベルのパネルですべて既読にする',
    ui: <ReadAllInPanel />,
    action: vi.mocked(markAllNotificationsReadAction),
  },
  {
    name: 'キャラシの登録を促す',
    ui: <RequestCharacterSheetsButton sessionId="session-1" pendingCount={1} />,
    action: vi.mocked(requestCharacterSheetsAction),
  },
];

const OtherFailure = () => {
  const { addMessage } = useSystemMessageActions();
  return (
    <button type="button" onClick={() => addMessage('danger', OTHER_FAILURE)}>
      別の操作
    </button>
  );
};

/** 画面の上部に出ているメッセージの文 */
const shownMessages = () =>
  screen.queryAllByRole('heading').map(({ textContent }) => textContent);

describe('画面の上部の失敗の知らせ', () => {
  it(
    'やり直すと前の失敗が消えて、また失敗しても1つだけ出る。ほかの操作の失敗は残る',
    { meta: { criteria: ['common.notice.retry-replaces'] } },
    () =>
      forEachCase(operations, async ({ ui, action }) => {
        const user = userEvent.setup();
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(notificationKeys.summary, {
          unreadCount: 1,
          latest: [unread],
        });
        const QueryWrapper = createQueryTestWrapper({ queryClient });
        render(
          <QueryWrapper>
            <JotaiProvider>
              <SystemMessage />
              <OtherFailure />
              {ui}
            </JotaiProvider>
          </QueryWrapper>,
        );
        const operate = () =>
          user.click(screen.getByRole('button', { name: /操作する|促す/ }));
        const failure = err({ message: '理由' });
        await user.click(screen.getByRole('button', { name: '別の操作' }));

        action.mockResolvedValueOnce(failure as never);
        await operate();
        await waitFor(() => expect(shownMessages()).toHaveLength(2));
        const shown = shownMessages();

        const retry = Promise.withResolvers<never>();
        action.mockReturnValueOnce(retry.promise);
        await operate();
        await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
        expect(shownMessages()).toEqual([OTHER_FAILURE]);

        await act(async () => retry.resolve(failure as never));
        await waitFor(() => expect(shownMessages()).toEqual(shown));
      }),
  );
});

describe('ログインが切れていたときのボタンの操作', () => {
  // ログアウトはログインが切れていても失敗しない
  const expirable = [
    { summary: '失敗しました', ui: <Preference />, action: onToggle },
    {
      summary: '投票できませんでした',
      ui: <Vote />,
      action: vi.mocked(toggleVoteAction),
    },
    {
      summary: '通知を既読にできませんでした',
      ui: <ReadOne />,
      action: vi.mocked(markNotificationReadAction),
    },
    {
      summary: '通知を既読にできませんでした',
      ui: <ReadAllInPanel />,
      action: vi.mocked(markAllNotificationsReadAction),
    },
    {
      summary: 'キャラシの登録を促せませんでした',
      ui: (
        <RequestCharacterSheetsButton sessionId="session-1" pendingCount={1} />
      ),
      action: vi.mocked(requestCharacterSheetsAction),
    },
  ];

  it(
    '上部の失敗の知らせの代わりに、できなかったことを添えたログインの案内を開く',
    { meta: { criteria: ['common.login-expired.action-prompt'] } },
    () =>
      forEachCase(expirable, async ({ summary, ui, action }) => {
        action.mockResolvedValueOnce(
          err({
            reason: 'unauthenticated',
            message: 'ログインが必要です',
          }) as never,
        );
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(notificationKeys.summary, {
          unreadCount: 1,
          latest: [unread],
        });
        const QueryWrapper = createQueryTestWrapper({ queryClient });
        render(
          <QueryWrapper>
            <JotaiProvider>
              <SystemMessage />
              <AuthPromptProvider>{ui}</AuthPromptProvider>
            </JotaiProvider>
          </QueryWrapper>,
        );
        await userEvent.click(
          screen.getByRole('button', { name: /操作する|促す/ }),
        );

        expect(await screen.findByRole('dialog')).toHaveTextContent(
          `ログインが切れたため、${summary}。ログインしてから、もう一度お試しください。`,
        );
        expect(
          document.querySelector('[aria-live="polite"]'),
        ).toBeEmptyDOMElement();
      }),
  );
});
