import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateDiscordDmPreference } from '../actions';
import { ProfileNotificationSection } from './ProfileNotificationSection';

import { err, ok } from '@/types/result';

vi.mock('../actions', () => ({ updateDiscordDmPreference: vi.fn() }));

type SaveResult = Awaited<ReturnType<typeof updateDiscordDmPreference>>;

const setup = (discordDmEnabled: boolean) => {
  const user = userEvent.setup();
  render(<ProfileNotificationSection discordDmEnabled={discordDmEnabled} />);
  return {
    user,
    dmSwitch: screen.getByRole('switch', { name: 'Discord DM通知' }),
    status: screen.getByRole('status'),
  };
};

describe('ProfileNotificationSection', () => {
  beforeEach(() => {
    vi.mocked(updateDiscordDmPreference).mockReset();
  });

  it(
    'スイッチは「Discord DM通知」の名前を持ち、保存済みの受信設定をオン・オフの状態で伝える',
    { meta: { criteria: ['profile.a11y.dm-switch'] } },
    () => {
      const { unmount } = render(
        <ProfileNotificationSection discordDmEnabled />,
      );
      expect(
        screen.getByRole('switch', { name: 'Discord DM通知', checked: true }),
      ).toHaveAccessibleDescription(/BotがDiscordのDMで送ります/);
      unmount();

      render(<ProfileNotificationSection discordDmEnabled={false} />);
      expect(
        screen.getByRole('switch', { name: 'Discord DM通知', checked: false }),
      ).toBeVisible();
    },
  );

  it('画面を開いたまま別の場所で設定が変わり、画面が取り直されたら、いまの設定を示す', () => {
    const { rerender } = render(
      <ProfileNotificationSection discordDmEnabled={false} />,
    );

    rerender(<ProfileNotificationSection discordDmEnabled />);

    expect(screen.getByRole('switch')).toBeChecked();
  });

  it(
    '切り替えるとその場で表示を変え、切り替え先の設定を保存して、保存したことを知らせる',
    { meta: { criteria: ['profile.dm.saved-notice'] } },
    async () => {
      vi.mocked(updateDiscordDmPreference).mockResolvedValue(ok(undefined));
      const { user, dmSwitch, status } = setup(false);
      expect(status).toBeEmptyDOMElement();

      await user.click(dmSwitch);

      expect(updateDiscordDmPreference).toHaveBeenCalledExactlyOnceWith(true);
      await waitFor(() => expect(status).toHaveTextContent('保存しました'));
      expect(dmSwitch).toBeChecked();

      await user.click(dmSwitch);

      expect(updateDiscordDmPreference).toHaveBeenLastCalledWith(false);
      await waitFor(() => expect(status).toHaveTextContent('保存しました'));
      expect(dmSwitch).not.toBeChecked();
    },
  );

  it(
    '保存中にスイッチを再び操作しても、新たな変更を送信しない',
    { meta: { criteria: ['profile.dm.pending'] } },
    async () => {
      const response = Promise.withResolvers<SaveResult>();
      vi.mocked(updateDiscordDmPreference).mockReturnValue(response.promise);
      const { user, dmSwitch, status } = setup(false);

      await user.click(dmSwitch);
      expect(status).toBeEmptyDOMElement();
      expect(dmSwitch).toBeChecked();

      await user.click(dmSwitch);
      await user.keyboard(' ');

      expect(updateDiscordDmPreference).toHaveBeenCalledTimes(1);
      expect(dmSwitch).toBeChecked();
      // キーボードで操作している人の位置を失わせない
      expect(dmSwitch).toHaveFocus();

      response.resolve(ok(undefined));
      await waitFor(() => expect(status).toHaveTextContent('保存しました'));
      expect(dmSwitch).toBeChecked();

      vi.mocked(updateDiscordDmPreference).mockResolvedValue(ok(undefined));
      await user.click(dmSwitch);
      expect(updateDiscordDmPreference).toHaveBeenLastCalledWith(false);
    },
  );

  it(
    '保存に失敗すると最後に保存した設定に戻って失敗を表示し、もう一度切り替えて保存できる',
    { meta: { criteria: ['profile.dm.save-failure'] } },
    async () => {
      vi.mocked(updateDiscordDmPreference).mockResolvedValueOnce(ok(undefined));
      const { user, dmSwitch, status } = setup(false);
      // 開いたときの設定ではなく、最後に保存した設定へ戻ることを確かめる
      await user.click(dmSwitch);
      await waitFor(() => expect(status).toHaveTextContent('保存しました'));

      vi.mocked(updateDiscordDmPreference).mockResolvedValueOnce(
        err({ message: '通知の設定を保存できませんでした' }),
      );
      await user.click(dmSwitch);
      await waitFor(() =>
        expect(status).toHaveTextContent('通知の設定を保存できませんでした'),
      );
      await waitFor(() => expect(dmSwitch).toBeChecked());

      vi.mocked(updateDiscordDmPreference).mockResolvedValueOnce(ok(undefined));
      await user.click(dmSwitch);
      expect(updateDiscordDmPreference).toHaveBeenLastCalledWith(false);
      await waitFor(() => expect(status).toHaveTextContent('保存しました'));
      expect(dmSwitch).not.toBeChecked();
    },
  );

  it('利用者を確認できずに保存できなかったときは、保存の失敗に理由を続けて表示する', async () => {
    vi.mocked(updateDiscordDmPreference).mockResolvedValue(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
    const { user, dmSwitch, status } = setup(false);

    await user.click(dmSwitch);

    await waitFor(() =>
      expect(status).toHaveTextContent(
        '通知の設定を保存できませんでした。ログインが必要です',
      ),
    );
    await waitFor(() => expect(dmSwitch).not.toBeChecked());
  });

  it('通信が途切れて結果が返らないときも、元の設定に戻して失敗を表示する', async () => {
    vi.mocked(updateDiscordDmPreference).mockRejectedValue(
      new Error('Failed to fetch'),
    );
    const { user, dmSwitch, status } = setup(true);

    await user.click(dmSwitch);

    await waitFor(() =>
      expect(status).toHaveTextContent('通知の設定を保存できませんでした'),
    );
    await waitFor(() => expect(dmSwitch).toBeChecked());
    expect(status).not.toHaveTextContent('Failed to fetch');
  });
});
