import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { beforeEach, expect, it, vi } from 'vitest';

import { mockUserSummaries } from '../../memberSearch/__mocks__/userSummaries';
import {
  filledSessionValues,
  mockSystems,
} from '../__mocks__/sessionFormMocks';
import { createSession } from '../adapter';
import { scenarioFixture } from './ScenarioSelectSection/fixtures';
import { SessionFormContainer } from './SessionFormContainer';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

/** 画面から Server Action までを通す。差し替えるのは DB と利用者の確認。 */

const { push, searchedUsers } = vi.hoisted(() => ({
  push: vi.fn(),
  searchedUsers: vi.fn(),
}));
vi.mock('../adapter');
vi.mock('../../../scenarios/adapter');
vi.mock('@/lib/currentUser');
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/app/(main)/sessions/revalidateSession', () => ({
  revalidateSession: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth' } } }) },
    from: () => ({
      select: () => ({ or: () => ({ limit: searchedUsers }) }),
    }),
  }),
}));

vi.setConfig({ testTimeout: 60_000 });

const [member] = mockUserSummaries;
if (isNil(member)) throw new Error('招待する人がいません');
const INPUT = {
  ...filledSessionValues,
  scheduleType: undefined,
  scheduleCandidates: undefined,
};
const FAILED = 'セッションを作成できませんでした';
const created = ok({ gameSessionId: '01KD0000000000000000000001' });

const setUp = () => {
  vi.resetAllMocks();
  searchedUsers.mockResolvedValue({ data: [member], error: null });
  vi.mocked(getCurrentUserId).mockResolvedValue(ok('viewer'));
  vi.mocked(createSession).mockResolvedValue(created as never);
};
beforeEach(setUp);
const forEachCase = createForEachCase({ setUp, tearDown: () => {} });

const failures = [
  [
    () =>
      vi
        .mocked(createSession)
        .mockResolvedValueOnce(err(new Error('violates check constraint'))),
    FAILED,
  ],
  // 応答が届かなかったとき
  [
    () =>
      vi
        .mocked(createSession)
        .mockRejectedValueOnce(new Error('violates check constraint')),
    FAILED,
  ],
  [
    () =>
      vi.mocked(getCurrentUserId).mockResolvedValueOnce(
        err({
          reason: 'unavailable',
          message:
            '利用者を確認できませんでした。時間をおいて再度お試しください',
        }),
      ),
    '利用者を確認できませんでした。時間をおいて再度お試しください',
  ],
] as const;

it('応答が返るまで、ボタンを押しても入力欄で Enter を押しても、もう一度送らせない', async () => {
  const response = Promise.withResolvers<typeof created>();
  vi.mocked(createSession).mockReturnValue(response.promise as never);
  const user = userEvent.setup();
  render(
    <JotaiProvider>
      <SessionFormContainer
        ownTemplates={[]}
        systems={mockSystems}
        currentUserId="viewer"
        creatorName="あかね"
        defaultValues={INPUT}
      />
    </JotaiProvider>,
  );
  const title = screen.getByRole('textbox', { name: 'セッション名' });
  await user.click(screen.getByRole('button', { name: 'セッションを作成' }));
  const pending = await screen.findByRole('button', { name: /作成中\.\.\./ });
  await user.click(pending);
  await user.type(title, '{Enter}');
  await act(async () => response.resolve(created));

  await waitFor(() => expect(push).toHaveBeenCalledOnce());
  expect(createSession).toHaveBeenCalledOnce();
});

it(
  '作成に失敗すると、入力と選んだ参加者・シナリオを保ったまま知らせて、もう一度作成できる。やり直すと前の知らせは消え、また失敗しても1つだけ出る',
  {
    meta: {
      criteria: [
        'sessions.new.error.save',
        'common.notice.retry-replaces#session-create',
      ],
    },
  },
  () =>
    forEachCase(failures, async ([failOnce, message]) => {
      const user = userEvent.setup();
      render(
        <JotaiProvider>
          <SystemMessage />
          <SessionFormContainer
            ownTemplates={[]}
            systems={mockSystems}
            currentUserId="viewer"
            creatorName="あかね"
            defaultValues={INPUT}
            initialScenario={scenarioFixture}
          />
        </JotaiProvider>,
      );
      await user.type(
        screen.getByRole('combobox', { name: '参加者を追加' }),
        member.user_name,
      );
      await user.click(
        await screen.findByRole('option', {
          name: new RegExp(member.nickname),
        }),
      );
      const invited = () =>
        screen.getByRole('button', {
          name: `${member.nickname}さんを外す`,
        });
      expect(invited()).toBeVisible();
      failOnce();
      await user.click(
        screen.getByRole('button', { name: 'セッションを作成' }),
      );

      expect(await screen.findByText(message)).toBeVisible();
      expect(screen.queryByText(/violates/)).toBeNull();
      expect(push).not.toHaveBeenCalled();
      expect(screen.getByRole('textbox', { name: 'セッション名' })).toHaveValue(
        filledSessionValues.sessionName,
      );
      expect(screen.getByRole('textbox', { name: '募集文' })).toHaveValue(
        filledSessionValues.sessionDescription,
      );
      expect(
        within(screen.getByRole('region', { name: 'シナリオ' })).getByText(
          scenarioFixture.name,
        ),
      ).toBeVisible();
      expect(invited()).toBeVisible();

      const retry =
        Promise.withResolvers<Awaited<ReturnType<typeof createSession>>>();
      vi.mocked(createSession).mockReturnValueOnce(retry.promise);
      await user.click(
        await screen.findByRole('button', { name: 'セッションを作成' }),
      );
      // 作り直している間から、前の知らせは消えている
      await waitFor(() => expect(screen.queryByText(message)).toBeNull());
      expect(push).not.toHaveBeenCalled();

      await act(async () =>
        retry.resolve(err(new Error('violates check constraint'))),
      );
      expect(await screen.findAllByText(FAILED)).toHaveLength(1);
      expect(push).not.toHaveBeenCalled();

      await user.click(
        await screen.findByRole('button', { name: 'セッションを作成' }),
      );
      await waitFor(() =>
        expect(push).toHaveBeenCalledExactlyOnceWith(
          '/sessions/01KD0000000000000000000001',
        ),
      );
      expect(createSession).toHaveBeenLastCalledWith(
        expect.objectContaining({
          sessionName: filledSessionValues.sessionName,
          scenarioId: scenarioFixture.scenarioId,
          invitedMembers: [
            { userId: member.user_id, participantType: 'PLAYER' },
          ],
        }),
        'viewer',
      );
    }),
);
