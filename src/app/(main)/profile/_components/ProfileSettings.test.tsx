import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { profileSettingsArgs } from '../__mocks__/profile';
import { updateDiscordDmPreference, updateProfile } from '../actions';
import { ProfileSettings } from './ProfileSettings';

import { err, ok } from '@/types/result';

vi.mock('../actions', () => ({
  updateProfile: vi.fn(),
  updateDiscordDmPreference: vi.fn(),
}));
vi.mock('@/app/(auth)/logout/actions', () => ({ logout: vi.fn() }));

const setup = () => {
  const user = userEvent.setup();
  render(<ProfileSettings {...profileSettingsArgs} />);

  const form = screen.getByRole('form', { name: 'プロフィールを編集' });
  const editor = within(form);

  return {
    user,
    form,
    nickname: editor.getByRole('textbox', { name: /表示名/ }),
    bio: editor.getByRole('textbox', { name: '自己紹介' }),
    save: screen.getByRole('button', { name: '更新する' }),
    reset: screen.getByRole('button', { name: '変更を取り消す' }),
    status: screen.getByText('変更はありません'),
    dmSwitch: screen.getByRole('switch', { name: 'Discord DM通知' }),
  };
};

describe('ProfileSettings', () => {
  beforeEach(() => {
    vi.mocked(updateProfile).mockReset();
    vi.mocked(updateDiscordDmPreference).mockReset();
  });

  it('変更なしでは操作を抑止し、表示名の入力エラーを欄と状態に表示する', async () => {
    const { user, form, nickname, save, reset, status } = setup();

    expect(status).toHaveTextContent('変更はありません');
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).not.toBeDisabled();
    expect(reset).toHaveAttribute('aria-disabled', 'true');
    fireEvent.submit(form);
    expect(updateProfile).not.toHaveBeenCalled();

    await user.clear(nickname);

    await waitFor(() => {
      expect(status).toHaveTextContent('入力内容を直すと更新できます');
    });
    expect(nickname).toHaveAccessibleDescription('表示名を入力してください');
    expect(nickname).toHaveAttribute('aria-invalid', 'true');
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(reset).toHaveAttribute('aria-disabled', 'false');
    expect(screen.getByText('表示名', { selector: 'strong' })).toBeVisible();

    await user.click(save);
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('入力中の値をプレビューし、変更を取り消すと初期値に戻す', async () => {
    const { user, nickname, bio, save, reset, status } = setup();

    await user.type(nickname, 'TRPG');
    await user.clear(bio);

    expect(status).toHaveTextContent('未保存の変更があります');
    expect(save).toHaveAttribute('aria-disabled', 'false');
    expect(screen.getByText('あかねTRPG')).toBeVisible();
    expect(screen.getByText('自己紹介はまだありません')).toBeVisible();

    await user.click(reset);

    expect(nickname).toHaveValue(profileSettingsArgs.initialValues.nickname);
    expect(bio).toHaveValue(profileSettingsArgs.initialValues.bio);
    expect(status).toHaveTextContent('変更はありません');
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(reset).toHaveAttribute('aria-disabled', 'true');
  });

  it(
    'プロフィール画像に Discord のアイコンを使うことを案内し、画像の入力欄は置かない',
    { meta: { criteria: ['profile.view.avatar-discord-icon'] } },
    () => {
      const { container } = render(
        <ProfileSettings {...profileSettingsArgs} />,
      );

      expect(
        screen.getByRole('img', { name: /のプロフィール画像$/ }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          'プロフィール画像には Discord のアイコンが表示されます。',
        ),
      ).toBeVisible();
      expect(container.querySelector('input[type="file"]')).toBeNull();
    },
  );

  it('自己紹介の文字数と上限を超えた場合のエラーを表示する', async () => {
    const { bio, save, status } = setup();

    fireEvent.change(bio, { target: { value: 'あ'.repeat(501) } });

    expect(await screen.findByText('501 / 500')).toBeVisible();
    await waitFor(() => {
      expect(bio).toHaveAccessibleDescription(
        '501 / 500 自己紹介は500文字以内で入力してください',
      );
    });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(status).toHaveTextContent('入力内容を直すと更新できます');
  });

  it('送信中の重複操作を抑止し、成功すると保存した値を取り消し先にする', async () => {
    const { user, nickname, save, reset, status } = setup();
    const response =
      Promise.withResolvers<Awaited<ReturnType<typeof updateProfile>>>();
    vi.mocked(updateProfile).mockReturnValue(response.promise);

    await user.type(nickname, 'TRPG');
    await user.click(save);

    await waitFor(() =>
      expect(status).toHaveTextContent('プロフィールを更新しています'),
    );
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).not.toBeDisabled();
    await user.click(save);
    expect(updateProfile).toHaveBeenCalledTimes(1);
    expect(updateProfile).toHaveBeenCalledWith({
      ...profileSettingsArgs.initialValues,
      nickname: 'あかねTRPG',
    });

    response.resolve(ok(undefined));
    await waitFor(() =>
      expect(status).toHaveTextContent('プロフィールを更新しました'),
    );
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(reset).toHaveAttribute('aria-disabled', 'true');

    await user.type(nickname, '会');
    await user.click(reset);
    expect(nickname).toHaveValue('あかねTRPG');
    expect(status).toHaveTextContent('変更はありません');
  });

  it('更新に失敗するとサーバーのエラーを表示し、入力値を保つ', async () => {
    const { user, nickname, save, reset, status } = setup();
    const error = 'プロフィールを更新できませんでした';
    vi.mocked(updateProfile).mockResolvedValue(err({ message: error }));

    await user.type(nickname, 'TRPG');
    await user.click(save);

    await waitFor(() => expect(status).toHaveTextContent(error));
    expect(nickname).toHaveValue('あかねTRPG');
    expect(save).toHaveAttribute('aria-disabled', 'false');
    expect(reset).toHaveAttribute('aria-disabled', 'false');

    await user.type(nickname, '会');
    expect(status).toHaveTextContent('未保存の変更があります');
  });

  it(
    'ユーザーIDが使われていると、ユーザーIDの欄の下にエラーを出して欄へ移る',
    {
      meta: { criteria: ['profile.input.user-name-taken-field'] },
    },
    async () => {
      const { user, form, nickname, save, status } = setup();
      const userName = within(form).getByRole('textbox', {
        name: /ユーザーID/,
      });
      const message = 'このユーザーIDは既に使用されています';
      vi.mocked(updateProfile).mockResolvedValue(
        err({ message, field: 'userName' }),
      );

      await user.clear(userName);
      await user.type(userName, 'trpg_player');
      await user.click(save);

      await waitFor(() =>
        expect(userName).toHaveAccessibleDescription(message),
      );
      expect(userName).toHaveAttribute('aria-invalid', 'true');
      expect(userName).toHaveFocus();
      expect(userName).toHaveValue('trpg_player');
      expect(status).not.toHaveTextContent(message);

      await user.type(userName, '2');
      await waitFor(() =>
        expect(userName).toHaveAttribute('aria-invalid', 'false'),
      );
      expect(save).toHaveAttribute('aria-disabled', 'false');
      expect(nickname).toHaveAttribute('aria-invalid', 'false');
    },
  );

  it(
    '通知のスイッチを切り替えると、「更新する」を押さなくても設定が保存される',
    { meta: { criteria: ['profile.dm.toggle-save'] } },
    async () => {
      vi.mocked(updateDiscordDmPreference).mockResolvedValue(ok(undefined));
      const { user, dmSwitch } = setup();
      expect(dmSwitch).not.toBeChecked();

      await user.click(dmSwitch);

      expect(updateDiscordDmPreference).toHaveBeenCalledExactlyOnceWith(true);
      expect(await screen.findByText(/オンにしました/)).toBeVisible();
      expect(dmSwitch).toBeChecked();
      expect(updateProfile).not.toHaveBeenCalled();
    },
  );

  it(
    '未保存の変更があるときに通知のスイッチを切り替えても、入力していた内容は欄に残る',
    { meta: { criteria: ['profile.dm.keeps-form-draft'] } },
    async () => {
      vi.mocked(updateDiscordDmPreference).mockResolvedValue(ok(undefined));
      const { user, nickname, bio, save, status, dmSwitch } = setup();
      await user.type(nickname, 'TRPG');
      await user.clear(bio);
      await user.type(bio, '書きかけ');

      await user.click(dmSwitch);
      expect(await screen.findByText(/オンにしました/)).toBeVisible();

      expect(nickname).toHaveValue('あかねTRPG');
      expect(bio).toHaveValue('書きかけ');
      expect(status).toHaveTextContent('未保存の変更があります');
      expect(save).toHaveAttribute('aria-disabled', 'false');
      expect(updateProfile).not.toHaveBeenCalled();
    },
  );

  it('通知のスイッチでEnterを押しても、未保存のプロフィールは保存されない', async () => {
    const { user, nickname, status, dmSwitch } = setup();
    await user.type(nickname, 'TRPG');
    expect(status).toHaveTextContent('未保存の変更があります');

    dmSwitch.focus();
    await user.keyboard('{Enter}');

    expect(updateProfile).not.toHaveBeenCalled();
    expect(status).toHaveTextContent('未保存の変更があります');
  });

  it('通知のスイッチを切り替えても、プロフィールの更新に失敗した知らせは消えない', async () => {
    vi.mocked(updateDiscordDmPreference).mockResolvedValue(ok(undefined));
    const error = 'プロフィールを更新できませんでした';
    vi.mocked(updateProfile).mockResolvedValue(err({ message: error }));
    const { user, nickname, save, status, dmSwitch } = setup();
    await user.type(nickname, 'TRPG');
    await user.click(save);
    await waitFor(() => expect(status).toHaveTextContent(error));

    await user.click(dmSwitch);
    expect(await screen.findByText(/オンにしました/)).toBeVisible();

    expect(status).toHaveTextContent(error);
  });
});
