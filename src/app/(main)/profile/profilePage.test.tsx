import {
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from '@supabase/supabase-js';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateProfile } from './actions';
import ErrorPage from './error';
import ProfilePage, { metadata } from './page';

import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { submitFromField } from '@/__tests__/helpers/submitFromField';
import { logout } from '@/app/(auth)/logout/actions';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { getCurrentUser } from '@/db/currentUser';
import * as supabaseServer from '@/lib/supabase/server';
import { err, ok } from '@/types/result';

import type { ReactNode } from 'react';
import type { UserRow } from '@/db/helpers';

vi.mock('@/context', () => ({
  useAuth: () => ({
    user: { userId: '01HUSER0000000000000000001' },
    isAuthenticated: true,
    isNewUser: false,
  }),
}));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));
vi.mock('@/db/currentUser');
vi.mock('./actions', () => ({
  updateProfile: vi.fn(),
  updateDiscordDmPreference: vi.fn(),
}));
vi.mock('@/app/(auth)/logout/actions', () => ({ logout: vi.fn() }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/profile',
}));

const userRow: UserRow = {
  userId: '01HUSER0000000000000000001',
  authUserId: 'auth-1',
  discordAccountId: '123',
  discordDmAnsweredAt: null,
  discordDmEnabled: false,
  userName: 'akane_trpg',
  nickname: 'あかね',
  bio: '週末に遊んでいます。',
  favoriteScenarios: null,
  image: '/api/avatars/akane.webp',
  role: 'MODERATOR',
  lastloginAt: null,
  createdAt: '2026-04-11T15:00:00+00:00',
  updatedAt: '2026-04-11T15:00:00+00:00',
};

type OpenOptions = {
  isLoggedIn?: boolean;
  metadata?: Record<string, unknown>;
  user?: Partial<UserRow>;
  /** 失敗させる問い合わせ（認証サーバーか、自分のプロフィールの取得） */
  failing?: 'auth' | 'profile';
};

const openPage = async ({
  isLoggedIn = true,
  metadata = {},
  user = {},
  failing,
}: OpenOptions = {}) => {
  const authFailure =
    failing === 'auth'
      ? new AuthRetryableFetchError('Service Unavailable', 503)
      : new AuthSessionMissingError();
  const isConfirmed = isLoggedIn && failing !== 'auth';
  vi.spyOn(supabaseServer, 'createClient').mockResolvedValue({
    auth: {
      getUser: async () =>
        isConfirmed
          ? {
              data: { user: { id: 'auth-1', user_metadata: metadata } },
              error: null,
            }
          : { data: { user: null }, error: authFailure },
    },
  } as never);
  vi.mocked(getCurrentUser).mockResolvedValue(
    failing === 'profile'
      ? err(new Error('canceling statement due to statement timeout'))
      : ok({ ...userRow, ...user }),
  );
  const loadRoute = async (): Promise<ReactNode> => (
    <AuthPromptProvider>
      {await ProfilePage()}
      <SystemMessage />
    </AuthPromptProvider>
  );
  await renderRoute(loadRoute, ErrorPage);
  return userEvent.setup();
};

const form = () =>
  within(screen.getByRole('form', { name: 'プロフィールを編集' }));
const field = (name: RegExp) => form().getByRole('textbox', { name });
const nickname = () => field(/^表示名/);
const userName = () => field(/^ユーザーID/);
const bio = () => field(/^自己紹介/);
const preview = () =>
  within(screen.getByRole('region', { name: 'プロフィール設定' }));
const account = () =>
  within(screen.getByRole('region', { name: 'アカウント' }));
const save = () => screen.getByRole('button', { name: '更新する' });
/** 更新の状態。role=status（<output>）なので、文言が変わると読み上げられる */
const status = () => {
  const footer = save().parentElement?.parentElement;
  if (isNil(footer)) throw new Error('更新の段がありません');
  return within(footer).getByRole('status');
};

const setUp = () => {
  vi.resetAllMocks();
};
beforeEach(setUp);
const forEachCase = createForEachCase({ setUp, tearDown: () => {} });

describe('プロフィール設定を開く', () => {
  it('タブの題名を「プロフィール設定」にする', () => {
    expect(metadata.title).toBe('プロフィール設定');
  });

  it(
    '未ログインなら、編集の画面の代わりにログインの案内を表示する',
    { meta: { criteria: ['profile.access.guest-login-required'] } },
    async () => {
      await openPage({ isLoggedIn: false });

      expect(
        screen.getByText('プロフィールを編集するにはログインが必要です'),
      ).toBeVisible();
      expect(screen.getByRole('button', { name: /ログイン/ })).toBeVisible();
      expect(screen.queryByRole('form')).toBeNull();
      expect(getCurrentUser).not.toHaveBeenCalled();
    },
  );

  it(
    '欄に、保存されている表示名・ユーザーID・自己紹介が入っている',
    { meta: { criteria: ['profile.view.initial-values'] } },
    async () => {
      await openPage();

      expect(nickname()).toHaveValue('あかね');
      expect(userName()).toHaveValue('akane_trpg');
      expect(bio()).toHaveValue('週末に遊んでいます。');
    },
  );

  it(
    '認証かプロフィールの取得に失敗すると、トップへ移らずログインも促さずに、失敗したことと再試行を表示する',
    { meta: { criteria: ['profile.view.load-error'] } },
    () =>
      forEachCase(['auth', 'profile'] as const, async (failing) => {
        await openPage({ failing });

        expect(
          screen.getByText('プロフィールを取得できませんでした'),
        ).toBeVisible();
        expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
        expect(screen.queryByRole('form')).toBeNull();
        expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      }),
  );

  it(
    'プロフィール画像は Discord のアイコンで、変える欄は無く、Discord のマークが重なる',
    { meta: { criteria: ['profile.view.avatar-discord-mark'] } },
    async () => {
      await openPage();

      expect(
        preview()
          .getByRole('img', { name: 'あかねのプロフィール画像' })
          .getAttribute('src'),
      ).toContain(encodeURIComponent('/api/avatars/akane.webp'));
      expect(
        preview().getByRole('img', { name: 'Discordのアイコン' }),
      ).toBeVisible();
      expect(document.querySelector('input[type="file"]')).toBeNull();
      expect(
        form()
          .getAllByRole('textbox')
          .map(({ id }) => id),
      ).toEqual(['nickname', 'userName', 'bio']);
    },
  );
});

describe('アカウントの欄', () => {
  it(
    'ログイン方法・権限・登録日を表示し、Discord の表示名は分かるときだけ添える',
    { meta: { criteria: ['profile.view.account'] } },
    () =>
      forEachCase(
        [
          [
            { custom_claims: { global_name: 'あかね（Discord）' } },
            'Discord（あかね（Discord））',
          ],
          [{}, 'Discord'],
        ] as const,
        async ([metadata, loginMethod]) => {
          await openPage({ metadata });

          const definitionOf = (term: string) =>
            account()
              .getAllByRole('definition')
              .find(
                (value) => value.previousElementSibling?.textContent === term,
              )?.textContent;
          expect(definitionOf('ログイン方法')).toBe(loginMethod);
          expect(definitionOf('権限')).toBe('モデレーター');
          expect(definitionOf('登録日')).toBe('2026年4月12日');
        },
      ),
  );

  it(
    'ログアウトに失敗すると、プロフィール設定に留まって知らせ、もう一度押せる',
    { meta: { criteria: ['profile.account.logout-failed'] } },
    async () => {
      vi.mocked(logout).mockResolvedValue(err(null));
      const user = await openPage();
      const button = account().getByRole('button', { name: 'ログアウト' });

      await user.click(button);

      expect(
        await screen.findByText(
          'ログアウトできませんでした。時間をおいてもう一度お試しください',
        ),
      ).toBeVisible();
      expect(nickname()).toHaveValue('あかね');
      const retry = Promise.withResolvers<never>();
      vi.mocked(logout).mockReturnValue(retry.promise);
      await user.click(button);
      await waitFor(() =>
        expect(
          screen.queryByText(
            'ログアウトできませんでした。時間をおいてもう一度お試しください',
          ),
        ).toBeNull(),
      );
      await act(async () => retry.reject(new Error('Failed to fetch')));
      expect(
        await screen.findByText(
          'ログアウトできませんでした。時間をおいてもう一度お試しください',
        ),
      ).toBeVisible();
      expect(logout).toHaveBeenCalledTimes(2);
    },
  );
});

describe('ほかの人からの見え方', () => {
  it(
    '欄に入力すると、保存する前に、表示名・ユーザーID・自己紹介が入力どおりに変わる',
    { meta: { criteria: ['profile.view.preview'] } },
    async () => {
      const user = await openPage();

      await user.type(nickname(), 'TRPG');
      await user.type(userName(), '.2');
      await user.type(bio(), 'よろしく');

      expect(
        preview().getByText('あかねTRPG', { selector: 'strong' }),
      ).toBeVisible();
      expect(preview().getByText('@akane_trpg.2')).toBeVisible();
      expect(preview().getByText('週末に遊んでいます。よろしく')).toBeVisible();
      expect(updateProfile).not.toHaveBeenCalled();
    },
  );

  it(
    '表示名と自己紹介を空にすると、代わりの文言を表示する',
    { meta: { criteria: ['profile.view.preview-empty'] } },
    async () => {
      const user = await openPage();

      await user.clear(nickname());
      await user.clear(bio());

      expect(
        preview().getByText('表示名', { selector: 'strong' }),
      ).toBeVisible();
      expect(preview().getByText('自己紹介はまだありません')).toBeVisible();
    },
  );
});

describe('入力の検証', () => {
  it(
    '表示名と自己紹介の文字数と上限を、入力するたびに数え直して表示する',
    {
      meta: {
        criteria: ['profile.view.nickname-count', 'profile.view.bio-count'],
      },
    },
    async () => {
      const user = await openPage({
        user: { bio: '月に二回ほど遊んでいます' },
      });
      expect(form().getByText('12 / 500')).toBeVisible();

      await user.type(bio(), '。');
      expect(form().getByText('13 / 500')).toBeVisible();

      expect(form().getByText('3 / 50')).toBeVisible();
      await user.type(nickname(), 'ゆ');
      expect(form().getByText('4 / 50')).toBeVisible();
    },
  );

  it(
    '規則に合わなくなると、その場で説明の代わりにエラーを表示し、更新できない',
    {
      meta: {
        criteria: ['profile.input.field-error', 'profile.a11y.labels'],
      },
    },
    async () => {
      const user = await openPage();
      const cases = [
        [nickname(), /^3 \/ 50$/, '表示名を入力してください'],
        [
          userName(),
          '英数字・アンダースコア・ドット、2〜32文字',
          'ユーザーIDは2文字以上で入力してください',
        ],
        [bio(), /^\d+ \/ 500$/, '自己紹介は500文字以内で入力してください'],
      ] as const;

      for (const [input, hint, message] of cases) {
        expect(input).toHaveAccessibleDescription(hint);
        expect(input).toHaveAttribute('aria-invalid', 'false');

        await user.clear(input);
        if (input === bio()) {
          await user.click(input);
          await user.paste('あ'.repeat(501));
        }

        await waitFor(() =>
          expect(input).toHaveAccessibleDescription(
            {
              nickname: `0 / 50 ${message}`,
              userName: message,
              bio: `501 / 500 ${message}`,
            }[input.id],
          ),
        );
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(status()).toHaveTextContent('入力内容を直すと更新できます');
        expect(save()).toHaveAttribute('aria-disabled', 'true');
        await user.click(save());
        await user.click(
          screen.getByRole('button', { name: '変更を取り消す' }),
        );
        await waitFor(() => expect(status()).toBeEmptyDOMElement());
      }
      expect(updateProfile).not.toHaveBeenCalled();
    },
  );

  const expectMessages = async (
    input: () => HTMLElement,
    cases: readonly (readonly [value: string, message: string])[],
  ) => {
    const user = await openPage();
    for (const [value, message] of cases) {
      await user.clear(input());
      if (value !== '') await user.paste(value);
      await waitFor(() =>
        expect(
          within(form().getByRole('alert')).getByText(message),
        ).toBeVisible(),
      );
    }
  };

  it(
    '表示名の誤りに合わせた文言を表示する',
    { meta: { criteria: ['profile.input.nickname-error-messages'] } },
    () =>
      expectMessages(nickname, [
        ['', '表示名を入力してください'],
        ['あ'.repeat(51), '表示名は50文字以内で入力してください'],
      ]),
  );

  it(
    'ユーザーIDの誤りに合わせた文言を表示する',
    { meta: { criteria: ['profile.input.user-name-error-messages'] } },
    () =>
      expectMessages(userName, [
        ['a', 'ユーザーIDは2文字以上で入力してください'],
        ['a'.repeat(33), 'ユーザーIDは32文字以内で入力してください'],
        [
          'taro-trpg',
          'ユーザーIDは英数字・アンダースコア・ドットのみ使用できます',
        ],
      ]),
  );
});

describe('更新', () => {
  it(
    '開いてから何も変えていない間は、更新も取り消しもできない',
    { meta: { criteria: ['profile.update.unchanged'] } },
    async () => {
      const user = await openPage();
      const reset = screen.getByRole('button', { name: '変更を取り消す' });

      expect(status()).toBeEmptyDOMElement();
      for (const button of [save(), reset]) {
        expect(button).toHaveAttribute('aria-disabled', 'true');
        await user.click(button);
      }
      expect(updateProfile).not.toHaveBeenCalled();
      expect(status()).toBeEmptyDOMElement();
    },
  );

  it(
    '値を変えると未保存になり、取り消すと最後に保存した値に戻る',
    {
      meta: {
        criteria: ['profile.update.dirty', 'profile.update.reset-to-saved'],
      },
    },
    async () => {
      const user = await openPage();
      const reset = screen.getByRole('button', { name: '変更を取り消す' });
      await user.type(nickname(), 'TRPG');
      await user.type(userName(), '2');
      await user.clear(bio());

      expect(status()).toHaveTextContent('未保存の変更があります');
      expect(save()).toHaveAttribute('aria-disabled', 'false');
      expect(reset).toHaveAttribute('aria-disabled', 'false');

      await user.click(reset);

      expect(nickname()).toHaveValue('あかね');
      expect(userName()).toHaveValue('akane_trpg');
      expect(bio()).toHaveValue('週末に遊んでいます。');
      expect(
        preview().getByText('あかね', { selector: 'strong' }),
      ).toBeVisible();
      expect(preview().getByText('@akane_trpg')).toBeVisible();
      expect(preview().getByText('週末に遊んでいます。')).toBeVisible();
      expect(status()).toBeEmptyDOMElement();
    },
  );

  it(
    '応答が返るまでは、書き換えも、更新・取り消し・ログアウトもできない',
    { meta: { criteria: ['profile.update.pending'] } },
    async () => {
      const response =
        Promise.withResolvers<Awaited<ReturnType<typeof updateProfile>>>();
      vi.mocked(updateProfile).mockReturnValue(response.promise);
      const user = await openPage();
      await user.type(nickname(), 'TRPG');

      await user.click(save());

      await waitFor(() =>
        expect(status()).toHaveTextContent('プロフィールを更新しています'),
      );
      for (const input of [nickname(), userName(), bio()]) {
        const { value } = input as HTMLInputElement;
        await user.type(input, '追記');
        expect(input).toHaveValue(value);
      }
      await user.click(save());
      await user.click(screen.getByRole('button', { name: '変更を取り消す' }));
      await user.click(account().getByRole('button', { name: 'ログアウト' }));
      expect(updateProfile).toHaveBeenCalledOnce();
      expect(nickname()).toHaveValue('あかねTRPG');
      expect(logout).not.toHaveBeenCalled();

      response.resolve(ok(undefined));
      await waitFor(() =>
        expect(status()).toHaveTextContent('プロフィールを更新しました'),
      );
    },
  );

  it(
    '成功すると、保存した値が欄に残り、取り消しの戻り先になる',
    { meta: { criteria: ['profile.update.success'] } },
    async () => {
      vi.mocked(updateProfile).mockResolvedValue(ok(undefined));
      const user = await openPage();
      await user.type(nickname(), 'TRPG');
      await user.click(save());

      await waitFor(() =>
        expect(status()).toHaveTextContent('プロフィールを更新しました'),
      );
      expect(updateProfile).toHaveBeenCalledExactlyOnceWith({
        nickname: 'あかねTRPG',
        userName: 'akane_trpg',
        bio: '週末に遊んでいます。',
      });
      expect(nickname()).toHaveValue('あかねTRPG');

      await user.type(nickname(), '会');
      await user.click(screen.getByRole('button', { name: '変更を取り消す' }));
      expect(nickname()).toHaveValue('あかねTRPG');
    },
  );

  /** 1回目は失敗させ、入力が残ったまま、もう一度更新できることを確かめる。 */
  const expectRetryAfter = async (fail: () => void, message: string) => {
    fail();
    const user = await openPage();
    await user.type(userName(), '2');
    await user.type(bio(), '追記');
    await user.click(save());

    await waitFor(() => expect(status()).toHaveTextContent(message));
    expect(screen.queryByText(/Failed to fetch/)).toBeNull();
    expect(userName()).toHaveValue('akane_trpg2');
    expect(bio()).toHaveValue('週末に遊んでいます。追記');

    vi.mocked(updateProfile).mockResolvedValue(ok(undefined));
    await user.type(userName(), '3');
    await user.click(save());
    await waitFor(() =>
      expect(status()).toHaveTextContent('プロフィールを更新しました'),
    );
    expect(updateProfile).toHaveBeenLastCalledWith({
      nickname: 'あかね',
      userName: 'akane_trpg23',
      bio: '週末に遊んでいます。追記',
    });
  };

  it(
    '使われているユーザーIDなら、そのことを表示し、直してもう一度更新できる',
    { meta: { criteria: ['profile.input.user-name-taken-field'] } },
    () =>
      expectRetryAfter(
        () =>
          vi
            .mocked(updateProfile)
            .mockResolvedValue(
              err({ message: 'このユーザーIDは既に使用されています' }),
            ),
        'このユーザーIDは既に使用されています',
      ),
  );

  it(
    '応答が返らずに失敗しても、決まった文言を表示し、もう一度更新できる',
    { meta: { criteria: ['profile.update.failed'] } },
    () =>
      expectRetryAfter(
        () =>
          vi
            .mocked(updateProfile)
            .mockRejectedValue(new Error('TypeError: Failed to fetch')),
        'プロフィールを更新できませんでした',
      ),
  );

  it('保存に失敗したと返ってきても、その文言を表示し、もう一度更新できる', () =>
    expectRetryAfter(
      () =>
        vi
          .mocked(updateProfile)
          .mockResolvedValue(
            err({ message: 'プロフィールを更新できませんでした' }),
          ),
      'プロフィールを更新できませんでした',
    ));

  it(
    'ログインが切れていたら案内を開き、ログインし直すと入力が戻って更新できる',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#profile',
          'common.login-expired.restore#profile',
          'common.login-expired.focus#profile',
          'common.login-expired.discard#profile',
        ],
      },
    },
    async () => {
      window.localStorage.clear();
      blurDisabledElements();
      const expired = err({
        reason: 'unauthenticated',
        message: 'ログインが必要です',
      } as const);
      vi.mocked(updateProfile).mockResolvedValueOnce(expired);
      const user = await openPage();
      await user.clear(nickname());
      await user.type(nickname(), 'ゆず');
      await user.click(save());

      expect(await screen.findByRole('dialog')).toHaveTextContent(
        'ログインが切れたため、プロフィールを更新できませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
      );
      expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      await user.click(screen.getByRole('button', { name: 'あとで' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(() => expect(save()).toHaveFocus());
      expect(nickname()).toHaveValue('ゆず');

      cleanup();
      await openPage();
      expect(
        await screen.findByText('ログインの前に入力していた内容を戻しました'),
      ).toBeVisible();
      expect(nickname()).toHaveValue('ゆず');
      expect(status()).toHaveTextContent('未保存の変更があります');

      // もう一度切れても、同じ画面のままログインし直して更新できれば、残した入力は消える
      vi.mocked(updateProfile).mockResolvedValueOnce(expired);
      submitFromField(nickname());
      await user.click(await screen.findByRole('button', { name: 'あとで' }));
      expect(window.localStorage.length).toBeGreaterThan(0);
      await waitFor(() => expect(save()).toHaveFocus());
      vi.mocked(updateProfile).mockResolvedValueOnce(ok(undefined));
      await user.click(save());
      await waitFor(() =>
        expect(status()).toHaveTextContent('プロフィールを更新しました'),
      );
      expect(window.localStorage).toHaveLength(0);
      cleanup();
      await openPage();
      expect(nickname()).toHaveValue('あかね');
    },
  );

  it('利用者を確認できずに失敗すると、理由も表示する', () =>
    expectRetryAfter(
      () =>
        vi.mocked(updateProfile).mockResolvedValue(
          err({
            reason: 'unavailable',
            message: '利用者を確認できませんでした',
          }),
        ),
      'プロフィールを更新できませんでした。利用者を確認できませんでした',
    ));

  it(
    '更新の状態は、読み上げられる1つの要素の文言として変わる',
    { meta: { criteria: ['profile.a11y.status-announced'] } },
    async () => {
      const responses = [
        Promise.withResolvers<Awaited<ReturnType<typeof updateProfile>>>(),
        Promise.withResolvers<Awaited<ReturnType<typeof updateProfile>>>(),
      ] as const;
      vi.mocked(updateProfile)
        .mockReturnValueOnce(responses[0].promise)
        .mockReturnValueOnce(responses[1].promise);
      const user = await openPage();
      // 要素ごと入れ替わると読み上げられないので、最初に取った要素を最後まで見る
      const announced = status();
      const expectAnnounced = (message: string) =>
        waitFor(() => {
          expect(announced).toBeInTheDocument();
          expect(announced).toHaveTextContent(message);
        });

      expect(announced).toBeEmptyDOMElement();
      await user.clear(nickname());
      await expectAnnounced('入力内容を直すと更新できます');
      await user.type(nickname(), 'ゆず');
      await expectAnnounced('未保存の変更があります');
      await user.click(save());
      await expectAnnounced('プロフィールを更新しています');
      responses[0].resolve(err({ message: '更新できませんでした' }));
      await expectAnnounced('更新できませんでした');
      await user.click(save());
      await expectAnnounced('プロフィールを更新しています');
      responses[1].resolve(ok(undefined));
      await expectAnnounced('プロフィールを更新しました');
    },
  );
});
