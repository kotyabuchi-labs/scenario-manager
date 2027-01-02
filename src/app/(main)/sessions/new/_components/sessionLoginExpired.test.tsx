import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { beforeEach, expect, it, vi } from 'vitest';

import { mockUserSummaries } from '../../memberSearch/__mocks__/userSummaries';
import { searchUsersAction } from '../../memberSearch/actions';
import {
  filledSessionValues,
  mockSystems,
} from '../__mocks__/sessionFormMocks';
import { createSessionAction } from '../actions';
import { scenarioFixture } from './ScenarioSelectSection/fixtures';
import { SessionFormContainer } from './SessionFormContainer';

import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import { logout } from '@/app/(auth)/logout/actions';
import { StaleFormDraftCleaner } from '@/app/(main)/_components/MainLayoutContent/StaleFormDraftCleaner';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { useLogout } from '@/hooks/useLogout';
import { err, ok } from '@/types/result';

const { push, useAuth } = vi.hoisted(() => ({
  push: vi.fn(),
  useAuth: vi.fn(),
}));
vi.mock('../actions');
vi.mock('../../memberSearch/actions');
vi.mock('@/app/(auth)/logout/actions');
vi.mock('@/context', () => ({ useAuth }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  unstable_rethrow: vi.fn(),
}));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));

vi.setConfig({ testTimeout: 60_000 });

const [member] = mockUserSummaries;
if (isNil(member)) throw new Error('招待する人がいません');
const RESTORED = 'ログインの前に入力していた内容を戻しました';

const signIn = (userId: string) =>
  useAuth.mockReturnValue({
    user: { userId },
    isAuthenticated: true,
    isNewUser: false,
  });
beforeEach(() => {
  vi.resetAllMocks();
  // __mocks__ の関数は resetAllMocks の対象に入らず、前の test の呼び出しが残る
  vi.mocked(createSessionAction).mockClear();
  window.localStorage.clear();
  signIn('viewer');
  vi.mocked(searchUsersAction).mockResolvedValue(ok([member]));
});

const openPage = (
  initial?: Pick<
    React.ComponentProps<typeof SessionFormContainer>,
    'defaultValues' | 'initialScenario'
  >,
) =>
  render(
    <JotaiProvider>
      <SystemMessage />
      <StaleFormDraftCleaner />
      <AuthPromptProvider>
        <SessionFormContainer
          ownTemplates={[]}
          systems={mockSystems}
          currentUserId="viewer"
          creatorName="あかね"
          {...initial}
        />
      </AuthPromptProvider>
    </JotaiProvider>,
  );
const title = () => screen.getByRole('textbox', { name: 'セッション名' });
const submit = () => screen.getByRole('button', { name: 'セッションを作成' });

const FILLED = {
  defaultValues: {
    ...filledSessionValues,
    scheduleType: 'later',
    scheduleCandidates: [],
  },
  initialScenario: scenarioFixture,
} as const satisfies Parameters<typeof openPage>[0];

/** 入力して送信し、ログインが切れていて失敗する */
const failByLoginExpired = async (beforeSubmit?: () => void) => {
  vi.mocked(createSessionAction).mockResolvedValueOnce(
    err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
  );
  const user = userEvent.setup();
  const page = openPage(FILLED);
  await user.type(
    screen.getByRole('combobox', { name: '参加者を追加' }),
    member.user_name,
  );
  await user.click(
    await screen.findByRole('option', { name: new RegExp(member.nickname) }),
  );
  beforeSubmit?.();
  await user.click(submit());
  return { user, page, dialog: await screen.findByRole('dialog') };
};

it(
  '作成のときにログインが切れていると、上部の知らせの代わりにログインの案内を開き、入力は残す',
  { meta: { criteria: ['common.login-expired.prompt#session-new'] } },
  async () => {
    const { user, dialog } = await failByLoginExpired();

    expect(
      within(dialog).getByText(
        'ログインが切れたため、セッションを作成できませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
      ),
    ).toBeVisible();
    expect(screen.queryByText('ログインが必要です')).toBeNull();

    await user.click(within(dialog).getByRole('button', { name: '閉じる' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(title()).toHaveValue(filledSessionValues.sessionName);
  },
);

it('セッション名の欄で Enter を押して送信しても、案内を閉じると送信のボタンに戻る', async () => {
  vi.mocked(createSessionAction).mockResolvedValueOnce(
    err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
  );
  const user = userEvent.setup();
  openPage(FILLED);
  await user.type(title(), '{Enter}');

  await closeLoginPrompt(user);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(submit()).toHaveFocus());
});

it(
  'ログインし直して画面を開くと、選んだシナリオと招待した人も含めて入力が戻り、作成できる',
  { meta: { criteria: ['common.login-expired.restore#session-new'] } },
  async () => {
    const { user, page } = await failByLoginExpired();
    page.unmount();
    openPage();

    expect(await screen.findByText(RESTORED)).toBeVisible();
    expect(title()).toHaveValue(filledSessionValues.sessionName);
    expect(screen.getByRole('textbox', { name: '募集文' })).toHaveValue(
      filledSessionValues.sessionDescription,
    );
    expect(
      within(screen.getByRole('region', { name: 'シナリオ' })).getByText(
        scenarioFixture.name,
      ),
    ).toBeVisible();
    expect(
      screen.getByRole('button', {
        name: `${member.nickname}さんを外す`,
      }),
    ).toBeVisible();

    vi.mocked(createSessionAction).mockResolvedValueOnce(ok(undefined));
    await user.click(submit());
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [[, first], [, second]] = vi.mocked(createSessionAction).mock
      .calls as [[string, unknown], [string, unknown]];
    expect(second).toEqual(first);
  },
);

it(
  'ほかの人がログインしたときは、入力を戻さない',
  { meta: { criteria: ['common.login-expired.owner-only'] } },
  async () => {
    const { page } = await failByLoginExpired();
    page.unmount();
    signIn('other');
    openPage();

    expect(title()).toHaveValue('');
    expect(screen.queryByText(RESTORED)).toBeNull();
    expect(window.localStorage).toHaveLength(0);
  },
);

it('ログインが切れたことに画面が先に気づいていても、入力を残して本人に戻す', async () => {
  const { page } = await failByLoginExpired(() =>
    useAuth.mockReturnValue({
      user: null,
      isAuthenticated: false,
      isNewUser: false,
    }),
  );
  page.unmount();
  signIn('viewer');
  openPage();

  expect(await screen.findByText(RESTORED)).toBeVisible();
  expect(title()).toHaveValue(filledSessionValues.sessionName);
});

it(
  '同じ画面のままログインし直して作成できたら、次に開いた画面に入力を戻さない',
  { meta: { criteria: ['common.login-expired.discard#session-new'] } },
  async () => {
    const { user, page, dialog } = await failByLoginExpired();
    await user.click(within(dialog).getByRole('button', { name: '閉じる' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    vi.mocked(createSessionAction).mockResolvedValueOnce(ok(undefined));
    // 送信中の表示が戻るのは、案内が開いたあとになる
    await user.click(
      await screen.findByRole('button', { name: 'セッションを作成' }),
    );
    await waitFor(() => expect(push).toHaveBeenCalled());
    page.unmount();
    openPage();

    expect(title()).toHaveValue('');
  },
);

it(
  'ログアウトすると、残した入力をブラウザーから消し、次に開いた画面に戻さない',
  { meta: { criteria: ['common.login-expired.discard#logout'] } },
  async () => {
    vi.mocked(logout).mockResolvedValue(ok(undefined));
    const { page } = await failByLoginExpired();
    page.unmount();
    expect(window.localStorage.length).toBeGreaterThan(0);
    const { result, unmount } = renderHook(useLogout, {
      wrapper: JotaiProvider,
    });

    await act(async () => result.current.handleLogout());

    expect(window.localStorage).toHaveLength(0);
    unmount();
    openPage();
    expect(title()).toHaveValue('');
    expect(screen.queryByText(RESTORED)).toBeNull();
  },
);
