import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import { updateProfile } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
  withUserRowRemoved,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { updateDiscordDmPreference } from '@/app/(main)/settings/actions';
import { getUserViewModel } from '@/app/(main)/users/[id]/viewModel';
import {
  checkUserNameAvailability,
  leaveSignup,
  registerUser,
} from '@/components/blocks/SignupModal/actions';
import { getOwnProfile } from '@/lib/ownProfile';
import { err } from '@/types/result';

import type { TestContext } from 'vitest';
import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';
import type { Database } from '@/db/types';

const UPDATE = 'action:src/app/(main)/profile/actions.ts#updateProfile';
const REGISTER =
  'action:src/components/blocks/SignupModal/actions.ts#registerUser';
const LEAVE = 'action:src/components/blocks/SignupModal/actions.ts#leaveSignup';
const DISCARD = 'rpc:discard_current_unregistered_account';
const SYNC = 'rpc:sync_current_user_discord_account';
const CHECK =
  'action:src/components/blocks/SignupModal/actions.ts#checkUserNameAvailability';
const TAKEN = 'このユーザーIDは既に使用されています';

type Fixture = NotificationIntegrationFixture;

/** ほかの利用者の行が変わっていないことまで見るため、RLS を通さずに全員の行を読む。 */
const readUsers = async () => {
  const { data, error } = await createIntegrationAdminClient()
    .from('users')
    .select('*')
    .order('user_id');
  if (isNil(data)) throw error;
  return data;
};

const appUserId = (fixture: Fixture, kind: NotificationUser) =>
  fixture.actors[kind].identity.appUserId;

const asUser = <T>(
  fixture: Fixture,
  kind: keyof Fixture['actors'],
  operation: () => Promise<T>,
) =>
  withIntegrationRequest(
    fixture.actors[kind],
    fixture.journal.ownerTag,
    operation,
  );

/** 利用者のページを本人が開いたときに、画面へ渡る利用者の表示データ。 */
const openUserPage = async (userName: string) => {
  const result = await getUserViewModel(`@${userName}`);
  if (!result.success) throw result.error;
  return result.data?.user;
};

type ProfileValues = {
  user_name: string;
  nickname: string;
  bio: string | null;
  favorite_scenarios: string | null;
};

/** 規則の範囲の端の値。どれも保存できる。 */
const boundaryValues = (): ProfileValues[] => [
  {
    user_name: uniqueUserName().padEnd(32, '_'),
    nickname: 'あ'.repeat(50),
    bio: 'あ'.repeat(500),
    favorite_scenarios: 'あ'.repeat(500),
  },
  { user_name: 'Z.', nickname: 'あ', bio: null, favorite_scenarios: null },
];

/** 規則に1つだけ合わない値。ほかの欄は合っている。 */
const INVALID_VALUES: readonly Partial<ProfileValues>[] = [
  { nickname: '' },
  { nickname: 'あ'.repeat(51) },
  { user_name: 'a' },
  { user_name: 'a'.repeat(33) },
  ...['ひらがな', 'taro-trpg', 'taro trpg', 'taro@trpg', 'taro\n'].map(
    (user_name) => ({ user_name }),
  ),
  { bio: 'あ'.repeat(501) },
  { favorite_scenarios: 'あ'.repeat(501) },
];

/** 重ならないユーザーID。ユーザーIDの規則に合わせ、32文字に収める。 */
const uniqueUserName = () => `T.${ulid()}`;

const run = (
  context: TestContext,
  actor: keyof Fixture['actors'],
  operation: Parameters<typeof withNotificationIntegrationFixture>[2],
) =>
  withNotificationIntegrationFixture(
    context,
    [{ role: 'operator', actor }],
    operation,
  );

/** 利用者の行だけを消して未登録の状態にし、その本人の request の中で操作して、元の行に戻す。 */
const withoutUserRow = (
  fixture: Fixture,
  kind: NotificationUser,
  operation: () => Promise<void>,
) =>
  // request は始めるときに登録済みの本人かを確かめるので、行を消すのは request の中で行う
  asUser(fixture, kind, () =>
    withUserRowRemoved(appUserId(fixture, kind), operation),
  );

describe.sequential('プロフィールの更新', () => {
  test(
    '保存した値が、開き直したプロフィール設定と自分の利用者のページに出て、ほかの人の行は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'profile-update-persists',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'creator-only', async (fixture, evidence) => {
        const userId = appUserId(fixture, 'creator-only');
        const others = async () =>
          (await readUsers()).filter(({ user_id }) => user_id !== userId);
        const before = await others();
        const userName = uniqueUserName();

        for (const [bio, savedBio] of [
          ['週末に遊んでいます。', '週末に遊んでいます。'],
          ['', null],
        ] as const) {
          const input = { userName, nickname: '新しい名前', bio };
          const saved = { ...input, bio: savedBio };
          expect(
            await asUser(fixture, 'creator-only', () => updateProfile(input)),
          ).toEqual({ success: true, data: undefined });

          const settings = await asUser(fixture, 'creator-only', getOwnProfile);
          expect(settings).toMatchObject({ status: 'registered', user: saved });
          expect(
            await asUser(fixture, 'creator-only', () => openUserPage(userName)),
          ).toMatchObject(saved);
        }
        expect(await others()).toEqual(before);
        completeIntegrationCheck(evidence, UPDATE, 'persist');
      });
    },
  );

  test(
    'ログインしていない呼び出しは拒否され、どの利用者のプロフィールも変わらない',
    {
      meta: {
        ledger: {
          caseId: 'profile-update-guest-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'anonymous', async (fixture, evidence) => {
        const before = await readUsers();

        expect(
          await asUser(fixture, 'anonymous', () =>
            updateProfile({
              userName: uniqueUserName(),
              nickname: '名前',
              bio: '',
            }),
          ),
        ).toMatchObject({
          success: false,
          error: { reason: 'unauthenticated' },
        });
        await fixture.actors.anonymous.client
          .from('users')
          .update({ nickname: '名前' })
          .eq('user_id', appUserId(fixture, 'creator-only'));

        expect(await readUsers()).toEqual(before);
        completeIntegrationCheck(evidence, UPDATE, 'authorization');
      });
    },
  );

  test(
    '初回の登録を終えていない人の呼び出しは、登録を促すエラーで拒否され、どの利用者の行も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'profile-update-unregistered-deny',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'outsider', async (fixture, evidence) => {
        await withoutUserRow(fixture, 'outsider', async () => {
          const before = await readUsers();

          for (const save of [
            () =>
              updateProfile({
                userName: uniqueUserName(),
                nickname: '名前',
                bio: '',
              }),
            () => updateDiscordDmPreference(true),
          ]) {
            expect(await save()).toEqual({
              success: false,
              error: {
                reason: 'unregistered',
                message:
                  'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
              },
            });
            expect(await readUsers()).toEqual(before);
          }
        });
        completeIntegrationCheck(evidence, UPDATE, 'authorization');
      });
    },
  );

  test(
    'DB を直接呼んでも、他人のプロフィールと、自分の権限・認証の情報は書き換えられない',
    {
      meta: {
        ledger: {
          caseId: 'profile-update-direct-deny',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'outsider', async (fixture, evidence) => {
        const before = await readUsers();
        const { client } = fixture.actors.outsider;
        const update = (
          userId: string,
          values: Database['public']['Tables']['users']['Update'],
        ) =>
          client
            .from('users')
            .update(values)
            .eq('user_id', userId)
            .select('user_id');

        for (const values of [
          { nickname: '書き換え' },
          { user_name: uniqueUserName() },
          { bio: '書き換え' },
        ]) {
          const { data } = await update(
            appUserId(fixture, 'creator-only'),
            values,
          );
          expect(data ?? []).toEqual([]);
        }
        for (const values of [
          { role: 'MODERATOR' },
          { auth_user_id: crypto.randomUUID() },
          { discord_account_id: '999999999999999999' },
        ] as const) {
          const { error } = await update(
            appUserId(fixture, 'outsider'),
            values,
          );
          expect(error?.code).toBe('42501');
        }
        const others = await update(appUserId(fixture, 'creator-only'), {
          discord_account_id: null,
        });
        expect(others.error?.code).toBe('42501');

        expect(await readUsers()).toEqual(before);
        completeIntegrationCheck(evidence, UPDATE, 'authorization');
      });
    },
  );

  test(
    '使われているユーザーIDには、画面からも DB の直接の書き込みでも変えられない。大文字と小文字が違えば変えられる',
    {
      meta: {
        ledger: {
          caseId: 'profile-user-name-unique',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'creator-only', async (fixture, evidence) => {
        const taken = uniqueUserName();
        const values = { nickname: '名前', bio: '' };
        expect(
          await asUser(fixture, 'outsider', () =>
            updateProfile({ ...values, userName: taken }),
          ),
        ).toEqual({ success: true, data: undefined });
        const before = await readUsers();

        expect(
          await asUser(fixture, 'creator-only', () =>
            updateProfile({ ...values, userName: taken }),
          ),
        ).toEqual({
          success: false,
          error: { message: TAKEN, field: 'userName' },
        });
        const direct = await fixture.actors['creator-only'].client
          .from('users')
          .update({ user_name: taken })
          .eq('user_id', appUserId(fixture, 'creator-only'));
        expect(direct.error?.code).toBe('23505');
        expect(await readUsers()).toEqual(before);

        const lowerCase = taken.toLowerCase();
        expect(lowerCase).not.toBe(taken);
        expect(
          await asUser(fixture, 'creator-only', () =>
            updateProfile({ ...values, userName: lowerCase }),
          ),
        ).toEqual({ success: true, data: undefined });
        const names = (await readUsers()).map(({ user_name }) => user_name);
        expect(names).toEqual(expect.arrayContaining([taken, lowerCase]));
        completeIntegrationCheck(evidence, UPDATE, 'validation');
      });
    },
  );

  test(
    '規則に合わない値には、画面を通さない更新でも DB の直接の書き込みでも変えられない',
    {
      meta: {
        ledger: {
          caseId: 'profile-input-rules',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'creator-only', async (fixture, evidence) => {
        const userId = appUserId(fixture, 'creator-only');
        const write = (values: Partial<ProfileValues>) =>
          fixture.actors['creator-only'].client
            .from('users')
            .update(values)
            .eq('user_id', userId)
            .select('user_id');
        for (const values of boundaryValues()) {
          expect((await write(values)).data).toEqual([{ user_id: userId }]);
        }
        const before = await readUsers();

        for (const invalid of INVALID_VALUES) {
          const { user_name, nickname, bio, favorite_scenarios } = {
            user_name: uniqueUserName(),
            nickname: '名前',
            bio: '',
            ...invalid,
          };
          // 好きなシナリオは、プロフィールの更新では受け取らない
          if (isNil(favorite_scenarios)) {
            expect(
              await asUser(fixture, 'creator-only', () =>
                updateProfile({
                  userName: user_name,
                  nickname,
                  bio: bio ?? '',
                }),
              ),
            ).toEqual({
              success: false,
              error: { message: expect.any(String) },
            });
          }
          expect((await write(invalid)).error?.code).toBe('23514');
          expect(await readUsers()).toEqual(before);
        }
        completeIntegrationCheck(evidence, UPDATE, 'validation');
      });
    },
  );
});

describe.sequential('初回の登録', () => {
  const input = (userName = uniqueUserName()) => ({
    userName,
    nickname: 'はじめて',
    bio: 'はじめまして。',
    favoriteScenarios: '',
    discordDmEnabled: false,
  });

  test(
    'ログインしていない呼び出しは拒否され、利用者は作られない',
    {
      meta: {
        ledger: {
          caseId: 'signup-guest-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'anonymous', async (fixture, evidence) => {
        const before = await readUsers();

        expect(
          (
            await asUser(fixture, 'anonymous', () =>
              registerUser(input(), false),
            )
          ).success,
        ).toBe(false);
        const direct = await fixture.actors.anonymous.client.rpc(
          'register_current_user',
          {
            p_user_id: '01HSIGNUP00000000000000001',
            p_user_name: uniqueUserName(),
            p_nickname: '名前',
            p_dm_enabled: false,
          },
        );
        expect(direct.error?.code).toBe('42501');

        expect(await readUsers()).toEqual(before);
        completeIntegrationCheck(evidence, REGISTER, 'authorization');
      });
    },
  );

  test(
    '登録した値が自分の利用者のページに出て、もう一度登録しても2人目は作られない',
    {
      meta: {
        ledger: {
          caseId: 'signup-persists',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'outsider', async (fixture, evidence) => {
        const { identity } = fixture.actors.outsider;
        await withoutUserRow(fixture, 'outsider', async () => {
          const before = await readUsers();
          const [other] = before;
          if (isNil(other)) throw new Error('ほかの利用者がいません');
          expect(await registerUser(input(other.user_name), false)).toEqual(
            err({ field: 'userName', message: TAKEN }),
          );
          expect(await readUsers()).toEqual(before);

          const first = input();
          const result = await registerUser(first, false);
          if (!result.success) throw new Error(result.error.message);

          expect(await openUserPage(first.userName)).toMatchObject({
            userName: first.userName,
            nickname: first.nickname,
            bio: first.bio,
          });

          const registered = await readUsers();
          expect(
            registered.filter(
              ({ auth_user_id }) => auth_user_id === identity.authUserId,
            ),
          ).toEqual([
            expect.objectContaining({
              user_id: result.data,
              role: 'MEMBER',
            }),
          ]);
          expect((await registerUser(input(), false)).success).toBe(false);
          // 応答が途切れたあとの送り直しは、同じ内容の登録が済んでいれば成功にする
          expect(await registerUser(first, true)).toEqual(result);
          expect(
            (await registerUser({ ...first, nickname: '別の名前' }, true))
              .success,
          ).toBe(false);
          expect(await readUsers()).toEqual(registered);
        });
        completeIntegrationCheck(evidence, REGISTER, 'persist');
        completeIntegrationCheck(evidence, REGISTER, 'validation');
      });
    },
  );

  test(
    'Discord を連携していない人の登録では、プロフィールと未回答のDM通知の設定が一緒に残り、失敗するとどちらも作られない',
    {
      meta: {
        ledger: {
          caseId: 'signup-atomic',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'outsider', async (fixture, evidence) => {
        for (const discordDmEnabled of [true, false]) {
          await withoutUserRow(fixture, 'outsider', async () => {
            const before = await readUsers();
            const [other] = before;
            if (isNil(other)) throw new Error('ほかの利用者がいません');
            const values = {
              ...input(),
              favoriteScenarios: '悪霊の家',
              discordDmEnabled,
            };

            // 使われているユーザーIDでは、設定だけが残ることもない
            expect(
              await registerUser(
                { ...values, userName: other.user_name },
                false,
              ),
            ).toEqual(err({ field: 'userName', message: TAKEN }));
            expect(await readUsers()).toEqual(before);

            const result = await registerUser(values, false);
            if (!result.success) throw new Error(result.error.message);
            expect(
              (await readUsers()).find(
                ({ user_id }) => user_id === result.data,
              ),
            ).toMatchObject({
              user_name: values.userName,
              nickname: values.nickname,
              bio: values.bio,
              favorite_scenarios: values.favoriteScenarios,
              // fixture の利用者はメールアドレスで認証していて、Discord を連携していない
              discord_account_id: null,
              discord_dm_enabled: false,
              discord_dm_answered_at: null,
            });
          });
        }
        completeIntegrationCheck(evidence, REGISTER, 'atomicity');
      });
    },
  );

  test(
    '規則に合わない値では、画面を通さない登録でも DB の直接の呼び出しでも登録できない',
    {
      meta: {
        ledger: {
          caseId: 'signup-input-rules',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'outsider', async (fixture, evidence) => {
        const { client } = fixture.actors.outsider;
        await withoutUserRow(fixture, 'outsider', async () => {
          const before = await readUsers();
          for (const invalid of INVALID_VALUES) {
            const { user_name, nickname, bio, favorite_scenarios } = {
              user_name: uniqueUserName(),
              nickname: 'はじめて',
              bio: '',
              favorite_scenarios: '',
              ...invalid,
            };
            expect(
              await registerUser(
                {
                  userName: user_name,
                  nickname,
                  bio: bio ?? '',
                  favoriteScenarios: favorite_scenarios ?? '',
                  discordDmEnabled: false,
                },
                false,
              ),
            ).toEqual(err({ message: expect.any(String) }));
            const direct = await client.rpc('register_current_user', {
              p_user_id: ulid(),
              p_user_name: user_name,
              p_nickname: nickname,
              p_bio: bio ?? '',
              p_favorite_scenarios: favorite_scenarios ?? '',
              p_dm_enabled: false,
            });
            expect(direct.error?.code).toBe('23514');
            expect(await readUsers()).toEqual(before);
          }
        });
        completeIntegrationCheck(evidence, REGISTER, 'validation');
      });
    },
  );

  test(
    '登録の前に、ユーザーIDをほかの利用者が使っているかを確かめられる',
    {
      meta: {
        ledger: {
          caseId: 'signup-user-name-check',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'outsider', async (fixture, evidence) => {
        const taken = uniqueUserName();
        expect(
          await asUser(fixture, 'creator-only', () =>
            updateProfile({ userName: taken, nickname: '名前', bio: '' }),
          ),
        ).toEqual({ success: true, data: undefined });

        await withoutUserRow(fixture, 'outsider', async () => {
          for (const [userName, isAvailable] of [
            [taken, false],
            [taken.toLowerCase(), true],
            [uniqueUserName(), true],
          ] as const) {
            expect(await checkUserNameAvailability(userName)).toEqual({
              success: true,
              data: isAvailable,
            });
          }
        });
        completeIntegrationCheck(evidence, CHECK, 'response');
      });
    },
  );

  test(
    'DB を直接呼んでも、他人の Discord のアカウント ID や、一般以外の権限を持つ利用者は作れない',
    {
      meta: {
        ledger: {
          caseId: 'signup-own-account',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'outsider', async (fixture, evidence) => {
        const { client, identity } = fixture.actors.outsider;
        await withoutUserRow(fixture, 'outsider', async () => {
          const before = await readUsers();
          const row = {
            user_id: '01HSIGNUP00000000000000002',
            auth_user_id: identity.authUserId,
            user_name: uniqueUserName(),
            nickname: '名前',
          };
          for (const extra of [
            { discord_account_id: '999999999999999999' },
            { role: 'MODERATOR' },
          ] as const) {
            const inserted = await client
              .from('users')
              .insert({ ...row, ...extra });
            expect(inserted.error?.code).toBe('42501');

            // 登録の関数には、アカウント ID や権限を渡す口が無い
            const named = {
              p_user_id: row.user_id,
              p_user_name: row.user_name,
              p_nickname: row.nickname,
              p_dm_enabled: false,
              ...Object.fromEntries(
                Object.entries(extra).map(([key, value]) => [
                  `p_${key}`,
                  value,
                ]),
              ),
            };
            const called = await client.rpc('register_current_user', named);
            expect(called.error?.code).toBe('PGRST202');
          }
          expect(await readUsers()).toEqual(before);
        });
        completeIntegrationCheck(evidence, REGISTER, 'authorization');
      });
    },
  );

  test(
    '登録をやめると本人の認証の記録だけが消え、使っていたアカウントを登録済みの利用者が使える',
    {
      meta: {
        ledger: {
          caseId: 'signup-leave-frees-account',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'outsider', async (fixture, evidence) => {
        const { admin } = createIntegrationAdminClient().auth;
        const { authUserId } = fixture.actors.outsider.identity;
        const registeredId = fixture.actors['creator-only'].identity.authUserId;
        const email = (await admin.getUserById(authUserId)).data.user?.email;
        if (isNil(email)) throw new Error('認証の記録がありません');
        // 使っていたアカウントのつながりを、メールアドレスで確かめる（Discord の identity は supabase/tests が確かめる）
        const takeAccount = () =>
          admin.updateUserById(registeredId, { email, email_confirm: true });

        await withoutUserRow(fixture, 'outsider', async () => {
          const before = await readUsers();
          // 管理 API は、重複を DB の一意制約の失敗（500）として返す
          expect((await takeAccount()).error?.status).toBe(500);
          expect(
            (await admin.getUserById(registeredId)).data.user?.email,
          ).not.toBe(email);

          expect(await leaveSignup()).toEqual({
            success: true,
            data: undefined,
          });

          expect((await admin.getUserById(authUserId)).error?.code).toBe(
            'user_not_found',
          );
          expect(await readUsers()).toEqual(before);
          // 画面の側もログアウトしている
          expect(await getOwnProfile()).toMatchObject({
            status: 'guest',
          });
          // 途中で失敗したあとの押し直しや、別のタブに残ったトークンでも、ほかの記録は消えない
          const { client } = fixture.actors.outsider;
          expect(
            (await client.rpc('discard_current_unregistered_account')).error,
          ).toBeNull();
          // 残ったトークンでは、ログインできない利用者を作れない
          const late = await client.rpc('register_current_user', {
            p_user_id: ulid(),
            p_user_name: uniqueUserName(),
            p_nickname: '名前',
            p_dm_enabled: false,
          });
          expect(late.error?.code).toBe('42501');
          expect(await readUsers()).toEqual(before);

          expect((await takeAccount()).data.user?.email).toBe(email);
        });
        completeIntegrationCheck(evidence, LEAVE, 'persist');
        completeIntegrationCheck(evidence, DISCARD, 'persist');
      });
    },
  );

  test(
    '登録済みの利用者が登録をやめる処理を呼んでも拒否され、認証の記録も利用者も消えない',
    {
      meta: {
        ledger: {
          caseId: 'signup-leave-registered-deny',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'creator-only', async (fixture, evidence) => {
        const { client, identity } = fixture.actors['creator-only'];
        const before = await readUsers();

        await asUser(fixture, 'creator-only', async () => {
          expect(await leaveSignup()).toMatchObject({ success: false });
          expect(await getOwnProfile()).toMatchObject({ status: 'registered' });
        });
        const direct = await client.rpc('discard_current_unregistered_account');
        expect(direct.error?.code).toBe('42501');
        // ほかの人を指す口は無い
        const named = await client.rpc(
          'discard_current_unregistered_account',
          // @ts-expect-error 対象の利用者は引数で渡せない
          { p_auth_user_id: fixture.actors.outsider.identity.authUserId },
        );
        expect(named.error?.code).toBe('PGRST202');

        expect(await readUsers()).toEqual(before);
        const { admin } = createIntegrationAdminClient().auth;
        for (const id of [
          identity.authUserId,
          fixture.actors.outsider.identity.authUserId,
        ])
          expect((await admin.getUserById(id)).data.user?.id).toBe(id);
        completeIntegrationCheck(evidence, LEAVE, 'authorization');
        completeIntegrationCheck(evidence, DISCARD, 'authorization');
        completeIntegrationCheck(evidence, DISCARD, 'rls');
      });
    },
  );

  test(
    '未ログインでは、登録をやめる処理も Discord の番号を写す処理も拒否される',
    {
      meta: {
        ledger: {
          caseId: 'signup-leave-guest-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await run(context, 'anonymous', async (fixture, evidence) => {
        const { client } = fixture.actors.anonymous;
        const before = await readUsers();

        expect(
          await asUser(fixture, 'anonymous', () => leaveSignup()),
        ).toMatchObject({ success: false });
        for (const name of [
          'discard_current_unregistered_account',
          'sync_current_user_discord_account',
        ] as const)
          expect((await client.rpc(name)).error?.code).toBe('42501');

        expect(await readUsers()).toEqual(before);
        completeIntegrationCheck(evidence, LEAVE, 'authorization');
        completeIntegrationCheck(evidence, DISCARD, 'authorization');
        completeIntegrationCheck(evidence, SYNC, 'authorization');
      });
    },
  );
});
