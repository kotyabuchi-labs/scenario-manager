import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setVoteAction } from './feedback/actions';
import { useVoteToggle } from './feedback/hooks/useVoteToggle';
import { groupedNotifications } from './notifications/__mocks__/notificationMocks';
import { useNotificationRead } from './notifications/_components/NotificationsContent/useNotificationRead';
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from './notifications/actions';
import { notificationKeys } from './notifications/notificationQueries';
import { ScenarioDetailActions } from './scenarios/[id]/_components/ScenarioDetailPanel/ScenarioDetailActions';
import { RequestCharacterSheetsButton } from './sessions/[id]/_components/ParticipantsSection/RequestCharacterSheetsButton';
import { requestCharacterSheetsAction } from './sessions/[id]/actions';
import { FollowButton } from './users/[id]/_components/FollowButton';
import { setFollowAction } from './users/[id]/follow/actions';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { logout } from '@/app/(auth)/logout/actions';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt/AuthPromptProvider';
import { BottomNav } from '@/components/blocks/BottomNav';
import { useSummaryRead } from '@/components/blocks/NotificationBell/useSummaryRead';
import { SpeedDialFAB } from '@/components/blocks/SpeedDialFAB';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { useLogout } from '@/hooks/useLogout';
import { usePreferenceToggle } from '@/hooks/usePreferenceToggle';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { err } from '@/types/result';

import type { ReactNode } from 'react';

vi.mock('./feedback/actions');
vi.mock('./notifications/actions');
vi.mock('./sessions/[id]/actions');
vi.mock('./users/[id]/follow/actions');
vi.mock('@/app/(auth)/logout/actions');
vi.mock('@/context', () => ({ useAuth: () => ({ isAuthenticated: true }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/scenarios',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const onToggle = vi.fn();
const OTHER_FAILURE = 'ほかの操作の失敗';

/** isDone は、操作を終えた表示になっているか */
const Press = ({
  onPress,
  isDone,
}: {
  onPress: () => void;
  isDone?: boolean;
}) => (
  <button type="button" aria-pressed={isDone} onClick={onPress}>
    操作する
  </button>
);
const Preference = () => {
  const { pressed, toggle } = usePreferenceToggle({
    operation: 'favorite:scenario-1',
    value: false,
    onToggle,
    onSaved: vi.fn(),
    errorMessage: '失敗しました',
    unknownMessage: '確認できませんでした',
    isLoggedIn: true,
    loginMessage: '',
  });
  return <Press onPress={toggle} isDone={pressed} />;
};
const Vote = ({ feedbackId = 'feedback-1' }: { feedbackId?: string }) => {
  const { hasVoted, toggle } = useVoteToggle(feedbackId, false, 0);
  return <Press onPress={toggle} isDone={hasVoted} />;
};
const Logout = () => <Press onPress={useLogout().handleLogout} />;

const [unread] = groupedNotifications.filter(({ is_read }) => !is_read);
if (!unread) throw new Error('未読の通知がありません');
const ReadOne = ({
  notification = unread,
}: {
  notification?: typeof unread;
}) => {
  const { notifications, markOneRead } = useNotificationRead([notification]);
  return (
    <Press
      onPress={() => markOneRead(notification)}
      isDone={notifications.every(({ is_read }) => is_read)}
    />
  );
};
const ReadAllInPanel = () => <Press onPress={useSummaryRead().markAllRead} />;

const setUp = () => {
  vi.resetAllMocks();
};
beforeEach(setUp);
const forEachCase = createForEachCase({ setUp, tearDown: () => {} });

const operations = [
  { name: 'お気に入り・プレイ済み', ui: <Preference />, action: onToggle },
  {
    name: 'フォロー',
    ui: (
      <FollowButton
        userId="user-1"
        nickname="あかね"
        isFollowing={false}
        isLoggedIn
      />
    ),
    action: vi.mocked(setFollowAction),
  },
  { name: '投票', ui: <Vote />, action: vi.mocked(setVoteAction) },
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

const renderNotices = (ui: ReactNode) => {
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
};

const savedActions = {
  onSetFavorite: vi.fn(),
  onSetPlayed: vi.fn(),
};
const Scenario = ({ scenarioId }: { scenarioId: string }) => (
  <ScenarioDetailActions
    scenarioId={scenarioId}
    isLoggedIn
    canEdit={false}
    isFavorite={false}
    isPlayed={false}
    {...savedActions}
  />
);
/** 同じ種類の操作を、2つの対象に並べて出す */
const targetedOperations = [
  {
    ui: [<Vote key="1" />, <Vote key="2" feedbackId="feedback-2" />],
    name: '操作する',
    action: vi.mocked(setVoteAction),
  },
  {
    ui: [
      <Scenario key="1" scenarioId="scenario-1" />,
      <Scenario key="2" scenarioId="scenario-2" />,
    ],
    name: 'お気に入り',
    action: savedActions.onSetFavorite,
  },
  {
    ui: [
      <Scenario key="1" scenarioId="scenario-1" />,
      <Scenario key="2" scenarioId="scenario-2" />,
    ],
    name: 'プレイ済み',
    action: savedActions.onSetPlayed,
  },
  {
    ui: ['user-1', 'user-2'].map((userId) => (
      <FollowButton
        key={userId}
        userId={userId}
        nickname={userId}
        isFollowing={false}
        isLoggedIn
      />
    )),
    name: /フォローする/,
    action: vi.mocked(setFollowAction),
  },
  {
    ui: [
      <ReadOne key="1" />,
      <ReadOne
        key="2"
        notification={{
          ...unread,
          notification_id: '0193c8a0-0000-7000-8000-000000000002',
        }}
      />,
    ],
    name: '操作する',
    action: vi.mocked(markNotificationReadAction),
  },
  {
    ui: ['session-1', 'session-2'].map((sessionId) => (
      <RequestCharacterSheetsButton
        key={sessionId}
        sessionId={sessionId}
        pendingCount={1}
      />
    )),
    name: /促す/,
    action: vi.mocked(requestCharacterSheetsAction),
  },
];

describe('画面の上部の失敗の知らせ', () => {
  it(
    'やり直すと前の失敗が消えて、また失敗しても1つだけ出る。ほかの操作の失敗は残る',
    {
      meta: {
        criteria: [
          'common.notice.retry-replaces#button',
          'common.notice.retry-replaces#other-notices',
        ],
      },
    },
    () =>
      forEachCase(operations, async ({ ui, action }) => {
        const user = userEvent.setup();
        renderNotices(ui);
        const operate = () =>
          user.click(
            screen.getByRole('button', { name: /操作する|フォローする|促す/ }),
          );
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

  it(
    'PC とスマホのどちらのクイック操作でも、シェアをやり直すと前の失敗が消えて、また失敗しても1つだけ出る。ほかの操作の失敗は残る',
    {
      meta: {
        criteria: [
          'common.notice.retry-replaces#share',
          'common.notice.retry-replaces#other-notices',
        ],
      },
    },
    () =>
      forEachCase(
        [<SpeedDialFAB key="pc" isAuthenticated />, <BottomNav key="phone" />],
        async (ui) => {
          const user = userEvent.setup();
          const writeText = vi.spyOn(navigator.clipboard, 'writeText');
          renderNotices(ui);
          const share = async () => {
            await user.click(
              screen.getByRole('button', { name: 'メニューを開く' }),
            );
            await user.click(screen.getByRole('button', { name: 'シェア' }));
          };
          await user.click(screen.getByRole('button', { name: '別の操作' }));

          writeText.mockRejectedValueOnce(new Error('denied'));
          await share();
          await waitFor(() =>
            expect(shownMessages()).toEqual([
              OTHER_FAILURE,
              'リンクをシェアできませんでした',
            ]),
          );

          const retry = Promise.withResolvers<void>();
          writeText.mockReturnValueOnce(retry.promise);
          await share();
          await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
          expect(shownMessages()).toEqual([OTHER_FAILURE]);

          await act(async () => retry.reject(new Error('denied')));
          await waitFor(() =>
            expect(shownMessages()).toEqual([
              OTHER_FAILURE,
              'リンクをシェアできませんでした',
            ]),
          );
        },
      ),
  );

  it(
    '同じ種類の操作をやり直しても、別の対象とほかの操作の失敗は残る',
    { meta: { criteria: ['common.notice.retry-replaces#other-notices'] } },
    () =>
      forEachCase(targetedOperations, async ({ ui, name, action }) => {
        const user = userEvent.setup();
        renderNotices(ui);
        const operate = async (index: number) => {
          const button = screen.getAllByRole('button', { name })[index];
          if (!button) throw new Error('対象ごとのボタンが要ります');
          await user.click(button);
        };
        const failure = (message: string) =>
          err({ reason: 'unavailable', message }) as never;
        const first = expect.stringContaining('1つ目の対象の失敗');
        const second = expect.stringContaining('2つ目の対象の失敗');
        await user.click(screen.getByRole('button', { name: '別の操作' }));

        action.mockResolvedValueOnce(failure('1つ目の対象の失敗'));
        await operate(0);
        await waitFor(() =>
          expect(shownMessages()).toEqual([OTHER_FAILURE, first]),
        );
        action.mockResolvedValueOnce(failure('2つ目の対象の失敗'));
        await operate(1);
        await waitFor(() =>
          expect(shownMessages()).toEqual([OTHER_FAILURE, first, second]),
        );

        const retry = Promise.withResolvers<never>();
        action.mockReturnValueOnce(retry.promise);
        await operate(0);
        await waitFor(() =>
          expect(shownMessages()).toEqual([OTHER_FAILURE, second]),
        );

        await act(async () => retry.resolve(failure('1つ目の対象の失敗')));
        await waitFor(() =>
          expect(shownMessages()).toEqual([OTHER_FAILURE, second, first]),
        );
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
      action: vi.mocked(setVoteAction),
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
    '上部の失敗の知らせの代わりに、できなかったことを添えたログインの案内を開き、押す前の表示に戻す',
    {
      meta: {
        criteria: [
          'common.login-expired.action-prompt#notification-read',
          'common.login-expired.action-prompt#character-sheet-request',
        ],
      },
    },
    () =>
      forEachCase(expirable, async ({ summary, ui, action }) => {
        const response = Promise.withResolvers<never>();
        action.mockReturnValueOnce(response.promise);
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
        const button = screen.getByRole('button', { name: /操作する|促す/ });
        await userEvent.click(button);
        await act(async () =>
          response.resolve(
            err({
              reason: 'unauthenticated',
              message: 'ログインが必要です',
            }) as never,
          ),
        );

        expect(await screen.findByRole('dialog')).toHaveTextContent(
          `ログインが切れたため、${summary}。ログインしてから、もう一度お試しください。`,
        );
        expect(
          document.querySelector('[aria-live="polite"]'),
        ).toBeEmptyDOMElement();
        await waitFor(() => {
          expect(button).not.toHaveAttribute('aria-pressed', 'true');
          expect(button).not.toHaveAttribute('aria-disabled', 'true');
        });
        // ベルの件数と一覧
        expect(queryClient.getQueryData(notificationKeys.summary)).toEqual({
          unreadCount: 1,
          latest: [unread],
        });
      }),
  );
});
