import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { beforeEach, expect, it, vi } from 'vitest';

import { mockUserSummaries } from '../../memberSearch/__mocks__/userSummaries';
import { mockSystems } from '../__mocks__/sessionFormMocks';
import { SessionFormContainer } from './SessionFormContainer';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { scenarioFixture } from '@/app/(main)/scenarios/[id]/_components/ScenarioDetailPanel/fixtures';
import { searchScenarios } from '@/app/(main)/scenarios/adapter';
import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

/** 画面から Server Action までを通す。差し替えるのは DB と利用者の確認。 */

const { searchedUsers, preferences } = vi.hoisted(() => ({
  searchedUsers: vi.fn(),
  preferences: vi.fn(),
}));
vi.mock('../adapter');
vi.mock('@/app/(main)/scenarios/adapter');
vi.mock('@/lib/currentUser');
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/app/(main)/sessions/revalidateSession', () => ({
  revalidateSession: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => ({
      select: () =>
        table === 'users'
          ? { or: () => ({ limit: searchedUsers }) }
          : { in: () => ({ in: preferences }) },
    }),
  }),
}));

vi.setConfig({ testTimeout: 60_000 });

const [member] = mockUserSummaries;
if (isNil(member)) throw new Error('招待する人がいません');

const down = { data: null, error: { message: 'relation is down' } };
const UNAVAILABLE =
  '利用者を確認できませんでした。時間をおいて再度お試しください';
const unavailable = err({
  reason: 'unavailable' as const,
  message: UNAVAILABLE,
});
const UNREGISTERED =
  'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください';
const unregistered = err({
  reason: 'unregistered' as const,
  message: UNREGISTERED,
});
const RETRY_LATER = '時間をおいて再度お試しください';
/** 既定の絞り込み（PLが未プレイ・GMが回せる・メンバーが保有）に、作成者だけで当てはまる */
const matched = {
  data: [
    {
      scenario_id: scenarioFixture.scenarioId,
      user_id: 'viewer',
      is_played: false,
      can_keeper: true,
      had_scenario: true,
    },
  ],
  error: null,
};

const setUp = () => {
  vi.resetAllMocks();
  searchedUsers.mockResolvedValue({ data: [member], error: null });
  preferences.mockResolvedValue(matched);
  vi.mocked(getCurrentUserId).mockResolvedValue(ok('viewer'));
  vi.mocked(searchScenarios).mockResolvedValue(
    ok({ scenarios: [scenarioFixture], totalCount: 1 }),
  );
};
beforeEach(setUp);
const forEachCase = createForEachCase({ setUp, tearDown: () => {} });

const open = () => {
  render(
    <SessionFormContainer
      ownTemplates={[]}
      systems={mockSystems}
      currentUserId="viewer"
      creatorName="あかね"
    />,
  );
  return userEvent.setup();
};
const memberInput = () =>
  screen.getByRole('combobox', { name: '参加者を追加' });
const memberOption = () =>
  screen.findByRole('option', { name: new RegExp(member.nickname) });

const openScenarioSearch = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: /シナリオを検索/ }));
  return within(await screen.findByRole('dialog', { name: 'シナリオを選ぶ' }));
};
const candidate = { name: new RegExp(scenarioFixture.name) };

it(
  '参加者の検索に失敗すると、検索欄の近くに知らせ、入力を残したまま再試行で候補を出す',
  {
    meta: {
      criteria: ['sessions.new.error.member-search'],
      commonEvidence: ['session-new-member-search-retry'],
    },
  },
  () =>
    forEachCase(
      [
        [() => searchedUsers.mockResolvedValueOnce(down), RETRY_LATER],
        // 応答が届かなかったとき
        [
          () => searchedUsers.mockRejectedValueOnce(new Error('offline')),
          RETRY_LATER,
        ],
        [
          () => vi.mocked(getCurrentUserId).mockResolvedValueOnce(unavailable),
          UNAVAILABLE,
        ],
        [
          () => vi.mocked(getCurrentUserId).mockResolvedValueOnce(unregistered),
          UNREGISTERED,
        ],
      ] as const,
      async ([failOnce, detail]) => {
        failOnce();
        const user = open();
        await user.type(memberInput(), member.user_name);

        const field = memberInput().parentElement?.parentElement?.parentElement;
        const alert = await screen.findByRole('alert');
        expect(field).toContainElement(alert);
        expect(alert).toHaveTextContent(
          `利用者を検索できませんでした。${detail}再試行`,
        );
        expect(screen.queryByRole('option')).toBeNull();
        expect(memberInput()).toHaveValue(member.user_name);

        await user.click(within(alert).getByRole('button', { name: '再試行' }));
        expect(await memberOption()).toBeVisible();
        expect(screen.queryByRole('alert')).toBeNull();
        expect(memberInput()).toHaveFocus();
      },
    ),
);

it(
  'シナリオの検索に失敗すると、結果の区画に知らせ、前の候補も「見つからない」も出さず、再試行で候補を出す',
  {
    meta: {
      criteria: ['sessions.new.error.scenario-search'],
      commonEvidence: ['session-new-scenario-search-retry'],
    },
  },
  () =>
    forEachCase(
      [
        [
          () =>
            vi
              .mocked(searchScenarios)
              .mockResolvedValueOnce(err(new Error('relation is down'))),
          RETRY_LATER,
        ],
        // 応答が届かなかったとき
        [
          () =>
            vi
              .mocked(searchScenarios)
              .mockRejectedValueOnce(new Error('offline')),
          RETRY_LATER,
        ],
        [
          () => vi.mocked(getCurrentUserId).mockResolvedValueOnce(unavailable),
          UNAVAILABLE,
        ],
        [
          () => vi.mocked(getCurrentUserId).mockResolvedValueOnce(unregistered),
          UNREGISTERED,
        ],
      ] as const,
      async ([failOnce, detail]) => {
        const user = open();
        const dialog = await openScenarioSearch(user);
        expect(await dialog.findByRole('radio', candidate)).toBeVisible();

        failOnce();
        const nameInput = dialog.getByRole('searchbox', {
          name: 'シナリオ名で検索',
        });
        await user.type(nameInput, '館');

        const alert = await dialog.findByRole('alert');
        expect(alert).toHaveTextContent(
          `シナリオを検索できませんでした。${detail}再試行`,
        );
        expect(dialog.queryByRole('radio')).toBeNull();
        expect(dialog.queryByText(/見つかりません/)).toBeNull();
        expect(nameInput).toHaveValue('館');

        await user.click(within(alert).getByRole('button', { name: '再試行' }));
        expect(await dialog.findByRole('radio', candidate)).toBeVisible();
        expect(searchScenarios).toHaveBeenLastCalledWith(
          { scenarioName: '館' },
          'newest',
          20,
          0,
        );
        expect(dialog.queryByRole('alert')).toBeNull();
        expect(nameInput).toHaveFocus();
      },
    ),
);

it(
  '招待した人のプレイ状況を取得できなければ、絞り込んでいない候補を出さずに、条件を確認できなかったことと再試行を出す',
  { meta: { criteria: ['sessions.new.error.smart-filter'] } },
  async () => {
    preferences.mockResolvedValueOnce(down);
    const user = open();
    await user.type(memberInput(), member.user_name);
    await user.click(await memberOption());

    const dialog = await openScenarioSearch(user);
    const alert = await dialog.findByRole('alert');
    expect(alert).toHaveTextContent(
      `スマートフィルタの条件を確認できませんでした。${RETRY_LATER}再試行`,
    );
    expect(dialog.queryByRole('radio')).toBeNull();

    await user.click(within(alert).getByRole('button', { name: '再試行' }));
    expect(await dialog.findByRole('radio', candidate)).toBeVisible();
  },
);

it('検索を待つ間に入力を消すと、前の語の失敗も候補も出さない', async () => {
  for (const response of [down, { data: [member], error: null }]) {
    let respond = (_: unknown) => {};
    searchedUsers.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          respond = resolve;
        }),
    );
    const user = open();
    await user.type(memberInput(), member.user_name);
    await vi.waitFor(() => expect(searchedUsers).toHaveBeenCalled());
    await user.clear(memberInput());
    respond(response);

    await vi.waitFor(() =>
      expect(memberInput()).toHaveAttribute('aria-busy', 'false'),
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('option')).toBeNull();
    cleanup();
    searchedUsers.mockClear();
  }
});

it('検索を待つ間に候補を選ぶと、あとから届いた失敗も候補も出さない', async () => {
  for (const response of [down, { data: [member], error: null }]) {
    const user = open();
    await user.type(memberInput(), member.user_name.slice(0, -1));
    const option = await memberOption();

    let respond = (_: unknown) => {};
    searchedUsers.mockClear().mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          respond = resolve;
        }),
    );
    await user.type(memberInput(), member.user_name.slice(-1));
    await vi.waitFor(() => expect(searchedUsers).toHaveBeenCalled());
    await user.click(option);
    respond(response);

    await vi.waitFor(() =>
      expect(memberInput()).toHaveAttribute('aria-busy', 'false'),
    );
    expect(memberInput()).toHaveValue('');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('option')).toBeNull();
    cleanup();
  }
});
