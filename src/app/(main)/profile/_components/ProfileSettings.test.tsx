import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { profileSettingsArgs } from '../__mocks__/profile';
import { updateProfile } from '../actions';
import { ProfileSettings } from './ProfileSettings';

import { err } from '@/types/result';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../actions', () => ({ updateProfile: vi.fn() }));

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
  };
};

describe('ProfileSettings', () => {
  beforeEach(() => {
    vi.mocked(updateProfile).mockReset();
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
