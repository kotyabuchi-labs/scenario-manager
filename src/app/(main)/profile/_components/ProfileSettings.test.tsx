import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { profileSettingsArgs } from '../__mocks__/profile';
import { updateDiscordDmPreference, updateProfile } from '../actions';
import { ProfileSettings } from './ProfileSettings';

import { err, ok } from '@/types/result';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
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
    status: within(
      screen.getByRole('button', { name: '更新する' }).closest('div')
        ?.parentElement as HTMLElement,
    ).getByRole('status'),
    dmSwitch: screen.getByRole('switch', { name: 'Discord DM通知' }),
  };
};

describe('ProfileSettings', () => {
  beforeEach(() => {
    vi.mocked(updateProfile).mockReset();
    vi.mocked(updateDiscordDmPreference).mockReset();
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
    'アカウントの欄の下に、利用規約とプライバシーポリシーへのリンクを表示する',
    { meta: { criteria: ['terms.entry.settings', 'privacy.entry.settings'] } },
    () => {
      setup();

      const account = screen.getByRole('heading', { name: 'アカウント' });
      for (const [name, href] of [
        ['利用規約', '/terms'],
        ['プライバシーポリシー', '/privacy'],
      ] as const) {
        const link = screen.getByRole('link', { name });
        expect(link).toHaveAttribute('href', href);
        expect(
          account.compareDocumentPosition(link) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      }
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
      expect(await screen.findByText('保存しました')).toBeVisible();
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
      expect(await screen.findByText('保存しました')).toBeVisible();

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
    expect(await screen.findByText('保存しました')).toBeVisible();

    expect(status).toHaveTextContent(error);
  });

  it(
    'プロフィール画像に Discord のマークを重ね、画像の入力欄は置かない',
    { meta: { criteria: ['profile.view.avatar-discord-mark'] } },
    () => {
      const { container } = render(
        <ProfileSettings {...profileSettingsArgs} />,
      );

      expect(
        screen.getByRole('img', { name: /のプロフィール画像$/ }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('img', { name: 'Discordのアイコン' }),
      ).toBeVisible();
      expect(container.querySelector('input[type="file"]')).toBeNull();
    },
  );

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
});
