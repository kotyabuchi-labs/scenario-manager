import { composeStories } from '@storybook/react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { fn } from 'storybook/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  checkUserNameAvailability,
  leaveSignup,
  registerUser,
} from './actions';
import * as stories from './SignupModal.stories';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { err, ok } from '@/types/result';

vi.mock('./actions', () => ({
  checkUserNameAvailability: vi.fn(),
  leaveSignup: vi.fn(),
  registerUser: vi.fn(),
}));

const {
  Closed,
  Completion,
  GoogleStep1,
  GoogleStep2,
  Step1Default,
  Step1WithErrors,
  Step2Default,
  Step2Filled,
  Step3Default,
} = composeStories(stories);

const USER_NAME_RULE = '英数字・アンダースコア・ドット、2〜32文字';
const QUESTION = 'DiscordのDMで通知を受け取りますか？';

describe('SignupModal', () => {
  beforeEach(() => {
    mockVisibleClientRects();
    vi.mocked(checkUserNameAvailability).mockReset();
    vi.mocked(checkUserNameAvailability).mockResolvedValue(ok(true));
    vi.mocked(registerUser).mockReset();
    vi.mocked(registerUser).mockResolvedValue(ok('user-123'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it(
    '1手順目で、入力を残したままプライバシーポリシーを新しいタブで開ける',
    { meta: { criteria: ['privacy.entry.signup'] } },
    async () => {
      const user = userEvent.setup();
      render(<Step1Default />);
      const nickname = screen.getByRole('textbox', { name: /^表示名/ });
      await user.clear(nickname);
      await user.type(nickname, 'あかり');

      const link = screen.getByRole('link', {
        name: 'プライバシーポリシー（新しいタブで開く）',
      });
      expect(link).toBeVisible();
      expect(link).toHaveAttribute('href', '/privacy');
      expect(link).toHaveAttribute('target', '_blank');
      await user.click(link);
      expect(nickname).toHaveValue('あかり');
    },
  );

  it(
    '1手順目で、続けると利用規約に同意したものとみなされると示し、入力を残したまま新しいタブで開ける',
    { meta: { criteria: ['terms.entry.signup'] } },
    async () => {
      const user = userEvent.setup();
      render(<Step1Default />);
      const nickname = screen.getByRole('textbox', { name: /^表示名/ });
      await user.clear(nickname);
      await user.type(nickname, 'あかり');

      const link = screen.getByRole('link', {
        name: '利用規約（新しいタブで開く）',
      });
      expect(link).toBeVisible();
      expect(link.closest('p')).toHaveTextContent(
        /^続けると、利用規約.*に同意したものとみなされます/,
      );
      expect(
        screen.getByRole('button', { name: '次へ' }),
      ).toHaveAccessibleDescription(
        /続けると、利用規約.*に同意したものとみなされます/,
      );
      expect(link).toHaveAttribute('href', '/terms');
      expect(link).toHaveAttribute('target', '_blank');
      await user.click(link);
      expect(nickname).toHaveValue('あかり');
    },
  );

  it('基本情報に Discord のユーザーID・表示名・アバターを表示する', () => {
    render(<Step1Default />);

    expect(
      screen.getByRole('dialog', { name: 'プロフィール設定' }),
    ).toBeVisible();
    expect(screen.getByLabelText(/ユーザーID/)).toHaveValue('taro_trpg');
    expect(screen.getByLabelText(/表示名/)).toHaveValue('太郎');
    expect(screen.getByRole('img', { name: 'アバター' })).toBeVisible();
    expect(screen.getByText(USER_NAME_RULE)).toBeVisible();
  });

  it(
    '「次へ」と「戻る」で3手順の現在の手順とフォーカスが移り、入力が残る',
    {
      meta: {
        criteria: [
          'profile.signup.steps',
          'profile.signup.details-next',
          'profile.signup.details-back',
          'profile.signup.back-keeps-input',
          'profile.a11y.signup-focus',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      render(<Step1Default />);

      const steps = within(screen.getByRole('list', { name: '手順' }));
      const items = steps.getAllByRole('listitem');
      expect(items.map((item) => item.getAttribute('aria-current'))).toEqual([
        'step',
        null,
        null,
      ]);
      const [basicStep, detailsStep, notificationStep] = items;
      expect(basicStep).toHaveTextContent('基本情報');
      expect(detailsStep).toHaveTextContent('追加情報');
      expect(notificationStep).toHaveTextContent('通知');

      // Discord から入った初期値と違う内容にして進む
      const rewrite = async (label: RegExp, value: string) => {
        await user.clear(screen.getByLabelText(label));
        await user.type(screen.getByLabelText(label), value);
      };
      await rewrite(/ユーザーID/, 'haruka.trpg');
      await rewrite(/表示名/, 'はるか');
      await user.click(screen.getByRole('button', { name: '次へ' }));

      const bio = await screen.findByRole('textbox', { name: /自己紹介/ });
      expect(bio).toHaveFocus();
      expect(basicStep).toHaveTextContent('基本情報（済み）');
      expect(basicStep).not.toHaveAttribute('aria-current');
      expect(detailsStep).toHaveAttribute('aria-current', 'step');
      await user.type(bio, 'はじめまして');

      await user.click(screen.getByRole('button', { name: '次へ' }));

      expect(
        await screen.findByRole('heading', {
          name: QUESTION,
        }),
      ).toHaveFocus();
      expect(detailsStep).toHaveTextContent('追加情報（済み）');
      expect(detailsStep).not.toHaveAttribute('aria-current');
      expect(notificationStep).toHaveAttribute('aria-current', 'step');
      expect(registerUser).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: '戻る' }));

      const restoredBio = await screen.findByRole('textbox', {
        name: /自己紹介/,
      });
      expect(restoredBio).toHaveFocus();
      expect(restoredBio).toHaveValue('はじめまして');
      expect(detailsStep).toHaveAttribute('aria-current', 'step');

      await user.click(screen.getByRole('button', { name: '戻る' }));

      const userName = await screen.findByRole('textbox', {
        name: /ユーザーID/,
      });
      expect(userName).toHaveFocus();
      expect(userName).toHaveValue('haruka.trpg');
      expect(screen.getByLabelText(/表示名/)).toHaveValue('はるか');
      expect(basicStep).toHaveAttribute('aria-current', 'step');
    },
  );

  it(
    '基本情報が規則に合わないと、合わない欄だけにエラーを表示し、追加情報に進まない',
    { meta: { criteria: ['profile.signup.step1-blocked'] } },
    async () => {
      const user = userEvent.setup();
      render(<Step1WithErrors />);
      const userName = screen.getByLabelText(/ユーザーID/);
      const nickname = screen.getByLabelText(/表示名/);
      const next = screen.getByRole('button', { name: '次へ' });

      for (const [values, errors] of [
        [
          { userName: 'taro trpg', nickname: '太郎' },
          ['ユーザーIDは英数字・アンダースコア・ドットのみ使用できます'],
        ],
        [
          { userName: 'taro', nickname: 'あ'.repeat(51) },
          ['表示名は50文字以内で入力してください'],
        ],
        [
          { userName: '', nickname: '' },
          [
            'ユーザーIDは2文字以上で入力してください',
            '表示名を入力してください',
          ],
        ],
      ] as const) {
        fireEvent.change(userName, { target: { value: values.userName } });
        fireEvent.change(nickname, { target: { value: values.nickname } });
        await user.click(next);

        await waitFor(() =>
          expect(
            screen.getAllByRole('alert').map((alert) => alert.textContent),
          ).toEqual(errors),
        );
        expect(screen.queryByLabelText(/自己紹介/)).not.toBeInTheDocument();
      }
    },
  );

  it(
    '各欄は見出しを名前に持ち、説明とエラーが欄の説明になり、規則に合わない欄は無効になる',
    { meta: { criteria: ['profile.a11y.signup-labels'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(checkUserNameAvailability).mockResolvedValueOnce(ok(false));
      const { unmount } = render(<Step1Default />);
      const taken = screen.getByRole('textbox', { name: /^ユーザーID/ });
      await user.click(taken);
      await user.tab();
      await waitFor(() =>
        expect(taken).toHaveAttribute('aria-invalid', 'true'),
      );
      expect(taken).toHaveAccessibleDescription(
        `${USER_NAME_RULE} このユーザーIDは既に使用されています`,
      );
      unmount();

      render(<Step1Default />);
      /** 誤った値を入れて「次へ」を押し、無効の表示と説明を確かめてから元の値に戻す。 */
      const expectInvalid = async (
        name: RegExp,
        hint: string,
        invalidValue: string,
        invalidDescription: string,
      ) => {
        const input = screen.getByRole<HTMLInputElement>('textbox', { name });
        const { value } = input;
        expect(input).toHaveAttribute('aria-invalid', 'false');
        expect(input).toHaveAccessibleDescription(hint);

        fireEvent.change(input, { target: { value: invalidValue } });
        await user.click(screen.getByRole('button', { name: '次へ' }));

        await waitFor(() =>
          expect(input).toHaveAttribute('aria-invalid', 'true'),
        );
        expect(input).toHaveAccessibleDescription(invalidDescription);

        fireEvent.change(input, { target: { value } });
        await waitFor(() =>
          expect(input).toHaveAttribute('aria-invalid', 'false'),
        );
      };

      await expectInvalid(
        /^ユーザーID/,
        USER_NAME_RULE,
        'a',
        `${USER_NAME_RULE} ユーザーIDは2文字以上で入力してください`,
      );
      await expectInvalid(/^表示名/, '', '', '表示名を入力してください');

      await user.click(screen.getByRole('button', { name: '次へ' }));
      await screen.findByRole('textbox', { name: /^自己紹介/ });
      await expectInvalid(
        /^自己紹介/,
        '0 / 500文字',
        'あ'.repeat(501),
        '501 / 500文字 自己紹介は500文字以内で入力してください',
      );
      await expectInvalid(
        /^好きなシナリオ/,
        '0 / 500文字',
        'あ'.repeat(501),
        '501 / 500文字 500文字以内で入力してください',
      );
    },
  );

  /** ユーザーIDの欄の下に出る、確認の結果。 */
  const userNameStatus = () => {
    const field = screen.getByLabelText(/ユーザーID/).closest('form');
    if (isNil(field)) throw new Error('基本情報フォームが見つかりません');
    return within(field).getByRole('status');
  };
  const TAKEN = 'このユーザーIDは既に使用されています';
  type Availability = Awaited<ReturnType<typeof checkUserNameAvailability>>;

  it(
    'ユーザーIDの欄からフォーカスを外すと、使えるかを確かめて結果を表示する',
    {
      meta: {
        criteria: [
          'profile.signup.user-name-check-on-blur',
          'profile.a11y.signup-announced',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      render(<Step1Default />);
      const userName = screen.getByLabelText(/ユーザーID/);
      // 要素ごと入れ替わると読み上げられないので、最初に取った要素を最後まで見る
      const announced = userNameStatus();
      expect(announced).toBeEmptyDOMElement();

      for (const [value, isAvailable, message] of [
        ['new_user', true, '使用可能'],
        ['Existing.user', false, TAKEN],
      ] as const) {
        const check = Promise.withResolvers<Availability>();
        vi.mocked(checkUserNameAvailability).mockReturnValueOnce(check.promise);
        await user.clear(userName);
        await user.type(userName, value);
        expect(announced).toBeEmptyDOMElement();
        expect(checkUserNameAvailability).not.toHaveBeenCalledWith(value);

        await user.tab();
        expect(checkUserNameAvailability).toHaveBeenLastCalledWith(value);
        await waitFor(() => expect(announced).toHaveTextContent('確認中...'));

        check.resolve(ok(isAvailable));
        await waitFor(() => expect(announced).toHaveTextContent(message));
        expect(announced).toBeInTheDocument();
      }
      expect(checkUserNameAvailability).toHaveBeenCalledTimes(2);
    },
  );

  it('規則に合わないユーザーIDや、確かめたばかりのユーザーIDは問い合わせない', async () => {
    const user = userEvent.setup();
    render(<Step1Default />);
    const userName = screen.getByLabelText(/ユーザーID/);

    await user.clear(userName);
    await user.type(userName, 'taro trpg');
    await user.tab();
    expect(checkUserNameAvailability).not.toHaveBeenCalled();

    await user.clear(userName);
    await user.type(userName, 'taro');
    await user.tab();
    await waitFor(() => expect(userNameStatus()).toHaveTextContent('使用可能'));
    await user.click(userName);
    await user.tab();
    expect(checkUserNameAvailability).toHaveBeenCalledOnce();
  });

  it('確かめている間に値を直すと、前の値の結果は表示しない', async () => {
    const user = userEvent.setup();
    const first = Promise.withResolvers<Availability>();
    vi.mocked(checkUserNameAvailability).mockReturnValueOnce(first.promise);
    render(<Step1Default />);
    const userName = screen.getByLabelText(/ユーザーID/);

    await user.click(userName);
    await user.tab();
    await user.type(userName, '2');
    await user.tab();
    await waitFor(() => expect(userNameStatus()).toHaveTextContent('使用可能'));

    await act(async () => first.resolve(ok(false)));
    expect(userNameStatus()).toHaveTextContent('使用可能');
  });

  it(
    'ユーザーIDを確かめられなくても次へ進め、重複は登録を押したときに分かる',
    { meta: { criteria: ['profile.signup.user-name-check-failed'] } },
    async () => {
      const user = userEvent.setup();
      for (const fail of [
        () =>
          vi.mocked(checkUserNameAvailability).mockResolvedValueOnce(err(null)),
        () =>
          vi
            .mocked(checkUserNameAvailability)
            .mockRejectedValueOnce(new Error('TypeError: Failed to fetch')),
      ]) {
        fail();
        vi.mocked(registerUser).mockResolvedValueOnce(
          err({ message: TAKEN, field: 'userName' }),
        );
        const { unmount } = render(<Step1Default />);
        await user.click(screen.getByLabelText(/ユーザーID/));
        await user.tab();
        await waitFor(() => expect(userNameStatus()).toBeEmptyDOMElement());
        expect(screen.queryByRole('alert')).toBeNull();

        await user.click(screen.getByRole('button', { name: '次へ' }));
        await user.click(
          await screen.findByRole('button', { name: 'スキップ' }),
        );
        await user.click(
          await screen.findByRole('button', { name: '受け取る' }),
        );

        const userName = await screen.findByLabelText(/ユーザーID/);
        expect(screen.getByRole('alert')).toHaveTextContent(TAKEN);
        expect(userName).toHaveValue('taro_trpg');
        expect(userName).toHaveFocus();
        unmount();
      }
    },
  );

  it(
    'スキップと登録の結果を、読み上げられる1つの要素の文言で知らせ、登録の失敗は警告にする',
    { meta: { criteria: ['profile.a11y.signup-announced'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(registerUser).mockResolvedValueOnce(
        err({ message: 'ユーザー登録を完了できませんでした' }),
      );
      render(<Step2Default />);
      const announced = screen.getByRole('status');
      expect(announced).toBeEmptyDOMElement();

      await user.click(screen.getByRole('button', { name: 'スキップ' }));
      await waitFor(() =>
        expect(announced).toHaveTextContent('追加情報をスキップしました'),
      );

      await user.click(await screen.findByRole('button', { name: '受け取る' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'ユーザー登録を完了できませんでした',
      );
      // 同じ文のままだと、もう一度スキップしても読み上げられない
      expect(announced).toBeEmptyDOMElement();

      await user.click(await screen.findByRole('button', { name: '受け取る' }));
      await waitFor(() =>
        expect(announced).toHaveTextContent('登録が完了しました！'),
      );
      expect(announced).toBeInTheDocument();
    },
  );

  it('追加情報に自己紹介と好きなシナリオだけを表示する', () => {
    render(<Step2Default />);

    const bio = screen.getByLabelText('自己紹介');
    expect(bio).toHaveAttribute(
      'placeholder',
      '例: TRPGが大好きです。CoC7版をメインに遊んでいます。',
    );
    expect(bio).toHaveAccessibleDescription('0 / 500文字');
    const scenarios = screen.getByLabelText('好きなシナリオ');
    expect(scenarios).toHaveAttribute('placeholder', '例: 狂気山脈、悪霊の家');
    expect(scenarios).toHaveAccessibleDescription('0 / 500文字');
    expect(screen.queryByText('好きなシステム')).not.toBeInTheDocument();
  });

  it('自己紹介を編集すると文字数を更新する', async () => {
    const user = userEvent.setup();
    render(<Step2Filled />);

    const bio = screen.getByLabelText(/自己紹介/);
    expect(bio).toHaveValue('TRPGが大好きです。CoC7版をメインに遊んでいます。');
    expect(bio).toHaveAccessibleDescription('28 / 500文字');

    await user.clear(bio);
    await user.type(bio, 'はじめまして');

    expect(bio).toHaveAccessibleDescription('6 / 500文字');
  });

  it(
    '「スキップ」で追加情報を空にして通知の手順に進む',
    { meta: { criteria: ['profile.signup.skip-to-notification'] } },
    async () => {
      const user = userEvent.setup();
      render(<Step2Filled />);

      await user.click(screen.getByRole('button', { name: 'スキップ' }));

      expect(
        await screen.findByRole('heading', { name: QUESTION }),
      ).toHaveFocus();
      expect(registerUser).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: '戻る' }));

      expect(
        await screen.findByRole('textbox', { name: /自己紹介/ }),
      ).toHaveValue('');
      expect(screen.getByLabelText(/好きなシナリオ/)).toHaveValue('');
    },
  );

  it(
    '通知の手順を開くと、受け取るかどうかの質問と2つの選択肢を表示する',
    { meta: { criteria: ['auth.dm.new-prompt'] } },
    async () => {
      render(<Step3Default />);

      const heading = screen.getByRole('heading', { name: QUESTION });
      expect(heading).toBeVisible();
      expect(screen.getByRole('button', { name: '受け取る' })).toBeVisible();
      expect(
        screen.getByRole('button', { name: '受け取らない' }),
      ).toBeVisible();
      await waitFor(() => expect(heading).toHaveFocus());
    },
  );

  it(
    '「受け取る」を選ぶと、入力と同意を登録して完了の表示に進む',
    {
      meta: {
        criteria: [
          'profile.signup.dm-choice-completes',
          'profile.signup.completed',
          'profile.a11y.signup-focus',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      render(<Step2Filled />);

      await user.click(screen.getByRole('button', { name: '次へ' }));
      await user.click(await screen.findByRole('button', { name: '受け取る' }));

      const start = await screen.findByRole('button', { name: 'はじめる' });
      expect(registerUser).toHaveBeenCalledExactlyOnceWith(
        {
          userName: 'taro_trpg',
          nickname: '太郎',
          bio: 'TRPGが大好きです。CoC7版をメインに遊んでいます。',
          favoriteScenarios: '狂気山脈、悪霊の家',
          discordDmEnabled: true,
        },
        false,
      );
      const dialog = screen.getByRole('dialog');
      expect(
        within(dialog).getAllByText('登録が完了しました！').at(-1),
      ).toBeVisible();
      await waitFor(() => expect(start).toHaveFocus());
    },
  );

  it(
    '「受け取らない」を選ぶと、受け取らない回答を登録して完了の表示に進む',
    { meta: { criteria: ['profile.signup.dm-choice-completes'] } },
    async () => {
      const user = userEvent.setup();
      render(<Step3Default />);

      await user.click(screen.getByRole('button', { name: '受け取らない' }));

      expect(await screen.findByRole('status')).toHaveTextContent(
        '登録が完了しました！',
      );
      expect(registerUser).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ discordDmEnabled: false }),
        false,
      );
    },
  );

  it(
    '登録の応答が返るまで、どちらの回答を押しても再送しない',
    { meta: { criteria: ['profile.signup.pending'] } },
    async () => {
      const user = userEvent.setup({ pointerEventsCheck: 0 });

      for (const [selected, other] of [
        ['受け取る', '受け取らない'],
        ['受け取らない', '受け取る'],
      ] as const) {
        vi.mocked(registerUser).mockClear();
        const submission =
          Promise.withResolvers<Awaited<ReturnType<typeof registerUser>>>();
        vi.mocked(registerUser).mockReturnValueOnce(submission.promise);
        const { unmount } = render(<Step3Default />);

        const selectedButton = screen.getByRole('button', { name: selected });
        const otherButton = screen.getByRole('button', { name: other });
        await user.click(selectedButton);

        expect(await screen.findByRole('button', { name: /登録中/ })).toBe(
          selectedButton,
        );
        expect(selectedButton).toHaveFocus();
        expect(screen.getByRole('button', { name: '戻る' })).toBeDisabled();
        await user.click(selectedButton);
        await user.click(otherButton);
        expect(registerUser).toHaveBeenCalledOnce();

        submission.resolve(ok('user-123'));
        await screen.findByRole('button', { name: 'はじめる' });
        unmount();
      }
    },
  );

  it(
    '登録に失敗すると通知の手順に留まって警告し、入力を保ったまま選び直せる',
    {
      meta: {
        criteria: ['profile.signup.failed', 'profile.signup.no-answer'],
      },
    },
    async () => {
      const user = userEvent.setup();
      vi.mocked(registerUser)
        .mockResolvedValueOnce(
          err({ message: 'ユーザー登録を完了できませんでした' }),
        )
        .mockRejectedValueOnce(new Error('network error'))
        .mockRejectedValueOnce(new Error('network error'))
        .mockRejectedValueOnce(new Error('network error'));
      render(<Step2Filled />);

      await user.click(screen.getByRole('button', { name: '次へ' }));

      for (const [answer, notice] of [
        ['受け取る', 'ユーザー登録を完了できませんでした'],
        [
          '受け取らない',
          'サーバーに接続できず、ユーザー登録を完了できたか確認できませんでした',
        ],
      ] as const) {
        await user.click(await screen.findByRole('button', { name: answer }));
        expect(await screen.findByRole('alert')).toHaveTextContent(notice);
        expect(screen.getByRole('heading', { name: QUESTION })).toBeVisible();
      }

      // 押したボタンにフォーカスが残り、キーボードだけでも選び直せる
      expect(
        await screen.findByRole('button', { name: '受け取らない' }),
      ).toHaveFocus();
      await user.keyboard('{Enter}');

      await screen.findByRole('button', { name: 'はじめる' });
      // 結果の分からない登録と同じ内容なので、1回目から送り直しとして送る
      expect(registerUser).toHaveBeenCalledTimes(5);
      expect(registerUser).toHaveBeenLastCalledWith(
        {
          userName: 'taro_trpg',
          nickname: '太郎',
          bio: 'TRPGが大好きです。CoC7版をメインに遊んでいます。',
          favoriteScenarios: '狂気山脈、悪霊の家',
          discordDmEnabled: false,
        },
        true,
      );
    },
  );

  it(
    '応答が途切れたら、同じ内容を裏で送り直し、登録できれば完了に進む',
    { meta: { criteria: ['profile.signup.answer-lost'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(registerUser).mockRejectedValueOnce(new Error('network error'));
      render(<Step2Filled />);
      await user.click(screen.getByRole('button', { name: '次へ' }));
      await user.click(await screen.findByRole('button', { name: '受け取る' }));

      await screen.findByRole('button', { name: 'はじめる' });
      const [first, resent] = vi.mocked(registerUser).mock.calls;
      expect(resent).toEqual([first?.[0], true]);
      expect(first?.[1]).toBe(false);
      expect(registerUser).toHaveBeenCalledTimes(2);
    },
  );

  it('登録に失敗したあと「戻る」で追加情報に戻ると、警告が消える', async () => {
    const user = userEvent.setup();
    vi.mocked(registerUser).mockResolvedValueOnce(
      err({ message: 'ユーザー登録を完了できませんでした' }),
    );
    render(<Step3Default />);

    await user.click(screen.getByRole('button', { name: '受け取る' }));
    await screen.findByRole('alert');
    await user.click(await screen.findByRole('button', { name: '戻る' }));

    await screen.findByRole('textbox', { name: /自己紹介/ });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('前の手順の「次へ」を連続で押しても、回答を選んだことにしない', async () => {
    const user = userEvent.setup();
    render(<Step2Default />);
    await user.click(screen.getByRole('button', { name: '次へ' }));

    // ダブルクリックの2回目が、入れ替わった回答のボタンに当たった状態
    for (const name of ['受け取る', '受け取らない']) {
      fireEvent.click(await screen.findByRole('button', { name }), {
        detail: 2,
      });
    }
    expect(registerUser).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '受け取る' }));
    expect(registerUser).toHaveBeenCalledOnce();
  });

  it(
    '登録時にユーザーIDが重複したら基本情報に戻り、欄のエラーとフォーカスを表示する',
    {
      meta: {
        criteria: [
          'profile.signup.user-name-taken',
          'profile.a11y.signup-focus',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const message = 'このユーザーIDは既に使用されています';
      vi.mocked(registerUser).mockResolvedValueOnce(
        err({ message: message, field: 'userName' }),
      );
      render(<Step1Default />);

      await user.click(screen.getByRole('button', { name: '次へ' }));
      await user.type(
        await screen.findByRole('textbox', { name: /自己紹介/ }),
        '自己紹介',
      );
      await user.type(screen.getByLabelText(/好きなシナリオ/), '狂気山脈');
      await user.click(screen.getByRole('button', { name: '次へ' }));
      await user.click(await screen.findByRole('button', { name: '受け取る' }));

      const userName = await screen.findByRole('textbox', {
        name: /ユーザーID/,
      });
      const basicForm = userName.closest('form');
      if (isNil(basicForm)) throw new Error('基本情報フォームが見つかりません');
      expect(within(basicForm).getByRole('alert')).toHaveTextContent(message);
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(userName).toHaveValue('taro_trpg');
      expect(userName).toHaveAttribute('aria-invalid', 'true');
      expect(userName).toHaveFocus();
      expect(screen.getByLabelText(/表示名/)).toHaveValue('太郎');

      await user.clear(userName);
      await user.type(userName, 'new_user');
      await user.click(screen.getByRole('button', { name: '次へ' }));

      expect(
        await screen.findByRole('textbox', { name: /自己紹介/ }),
      ).toHaveValue('自己紹介');
      expect(screen.getByLabelText(/好きなシナリオ/)).toHaveValue('狂気山脈');
    },
  );

  it('完了画面を直接開くと「はじめる」にフォーカスがある', async () => {
    const onComplete = fn();
    const user = userEvent.setup();
    render(<Completion onComplete={onComplete} />);

    const start = screen.getByRole('button', { name: 'はじめる' });
    await waitFor(() => expect(start).toHaveFocus());
    await user.click(start);

    expect(onComplete).toHaveBeenCalledOnce();
  });

  it('isOpen が false の場合は表示しない', () => {
    render(<Closed />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it(
    'どの手順でも閉じるボタンがなく、Escape や幕のクリックでも閉じない',
    { meta: { criteria: ['profile.signup.cannot-dismiss'] } },
    async () => {
      const user = userEvent.setup({ pointerEventsCheck: 0 });
      const onComplete = fn();
      render(<Step1Default onComplete={onComplete} />);

      const dialog = screen.getByRole('dialog', { name: 'プロフィール設定' });
      const expectToStayOpen = async () => {
        expect(
          within(dialog).queryByRole('button', { name: '閉じる' }),
        ).toBeNull();
        await user.keyboard('{Escape}');
        expect(dialog).toBeVisible();

        const backdrop = document.querySelector(
          '[data-scope="dialog"][data-part="backdrop"]',
        );
        if (isNil(backdrop)) throw new Error('ダイアログの幕が見つかりません');
        await user.pointer({ keys: '[MouseLeft]', target: backdrop });
        expect(dialog).toBeVisible();
        // 開閉は親が持つので、閉じる合図も出していないことまで確かめる
        expect(onComplete).not.toHaveBeenCalled();
      };

      await waitFor(() =>
        expect(screen.getByLabelText(/ユーザーID/)).toHaveFocus(),
      );
      await expectToStayOpen();

      await user.click(screen.getByRole('button', { name: '次へ' }));
      await screen.findByRole('textbox', { name: /自己紹介/ });
      await expectToStayOpen();

      await user.click(screen.getByRole('button', { name: '次へ' }));
      await screen.findByRole('heading', { name: QUESTION });
      await expectToStayOpen();
    },
  );

  it(
    'Google で初めてログインした人は、ユーザーIDと表示名が空の基本情報と追加情報の2手順で登録する',
    {
      meta: {
        criteria: [
          'auth.providers.signup-two-steps',
          'auth.providers.signup-google-blank',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      render(<GoogleStep1 />);

      const steps = within(screen.getByRole('list', { name: '手順' }));
      expect(
        steps.getAllByRole('listitem').map((item) => item.textContent),
      ).toEqual(['1基本情報', '2追加情報']);
      const userName = screen.getByRole('textbox', { name: /^ユーザーID/ });
      const nickname = screen.getByRole('textbox', { name: /^表示名/ });
      expect(userName).toHaveValue('');
      expect(nickname).toHaveValue('');
      expect(screen.queryByRole('img', { name: 'アバター' })).toBeNull();

      // 開いた直後のフォーカスが入力の途中に移ってこないよう、先に待つ
      await waitFor(() => expect(userName).toHaveFocus());
      await user.type(userName, 'akane');
      await user.type(nickname, 'あかね');
      await user.click(screen.getByRole('button', { name: '次へ' }));
      await user.type(
        await screen.findByRole('textbox', { name: /自己紹介/ }),
        'はじめまして',
      );
      await user.click(screen.getByRole('button', { name: '登録する' }));

      await screen.findByRole('button', { name: 'はじめる' });
      expect(screen.queryByRole('heading', { name: QUESTION })).toBeNull();
      expect(registerUser).toHaveBeenCalledExactlyOnceWith(
        {
          userName: 'akane',
          nickname: 'あかね',
          bio: 'はじめまして',
          favoriteScenarios: '',
          discordDmEnabled: false,
        },
        false,
      );
    },
  );

  it('Google の登録でも、前の手順の「次へ」を連続で押しただけでは登録しない', async () => {
    const user = userEvent.setup();
    render(<GoogleStep2 />);
    const submit = screen.getByRole('button', { name: '登録する' });

    fireEvent.click(submit, { detail: 2 });
    expect(registerUser).not.toHaveBeenCalled();

    await user.click(submit);
    await screen.findByRole('button', { name: 'はじめる' });
    expect(registerUser).toHaveBeenCalledOnce();
  });

  it(
    '基本情報に、いま使っているログイン方法とアカウント名を表示する',
    { meta: { criteria: ['auth.providers.signup-current-account'] } },
    () => {
      for (const [SignupStep1, mark, accountName] of [
        [Step1Default, 'Discordでログイン中', 'taro_trpg'],
        [GoogleStep1, 'Googleでログイン中', 'akane@example.com'],
      ] as const) {
        const { unmount } = render(<SignupStep1 />);
        expect(screen.getByRole('img', { name: mark })).toBeVisible();
        expect(screen.getByText(accountName)).toBeVisible();
        unmount();
      }
    },
  );

  it(
    '「別の方法でログイン」に失敗すると、失敗したことを知らせ、入力を残したまま押し直せる',
    { meta: { criteria: ['auth.providers.restart-failed'] } },
    async () => {
      const user = userEvent.setup();
      const onLeave = fn();
      const message = 'ログイン方法を選び直せませんでした';
      vi.mocked(leaveSignup)
        .mockResolvedValueOnce(err({ message }))
        .mockRejectedValueOnce(new Error('network error'))
        .mockResolvedValueOnce(ok(undefined));
      render(<GoogleStep1 onLeave={onLeave} />);
      const nickname = screen.getByRole('textbox', { name: /^表示名/ });
      await waitFor(() =>
        expect(screen.getByLabelText(/ユーザーID/)).toHaveFocus(),
      );
      await user.type(nickname, 'あかね');

      for (const label of ['失敗の返事', '返事が届かない']) {
        await user.click(
          await screen.findByRole('button', { name: '別の方法でログイン' }),
        );
        await waitFor(() =>
          expect(screen.getByRole('alert'), label).toHaveTextContent(message),
        );
        expect(nickname, label).toHaveValue('あかね');
        expect(onLeave, label).not.toHaveBeenCalled();
      }

      await user.click(
        await screen.findByRole('button', { name: '別の方法でログイン' }),
      );
      await waitFor(() => expect(onLeave).toHaveBeenCalledOnce());
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );
});
