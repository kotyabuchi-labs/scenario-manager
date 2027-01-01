import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  mockPushClient,
  PUSH_USER_AGENTS,
} from '../../../../../.storybook/mocks/pushClient';
import { disablePush, enablePush } from '../pushActions';
import { PushSection } from './PushSection';

import { err, ok } from '@/types/result';

vi.mock('../pushActions', () => ({
  enablePush: vi.fn(),
  disablePush: vi.fn(),
  updatePushKind: vi.fn(),
}));

type SaveResult = Awaited<ReturnType<typeof enablePush>>;

const NAME = 'プッシュ通知';

let client: ReturnType<typeof mockPushClient> | null = null;

/** ブラウザの状態を決めて欄を開き（前に開いた欄は閉じる）、ブラウザの登録との突き合わせが済むまで待つ。 */
const open = async (
  options: Parameters<typeof mockPushClient>[0] & {
    isRegistered?: boolean;
  } = {},
) => {
  const { isRegistered = false, ...browser } = options;
  cleanup();
  client?.restore();
  client = mockPushClient(browser);
  const user = userEvent.setup();
  await act(async () => {
    render(<PushSection isPushRegistered={isRegistered} pushOptOuts={[]} />);
  });
  return {
    user,
    client,
    section: within(screen.getByRole('region', { name: NAME })),
    pushSwitch: screen.getByRole('switch', { name: NAME }),
  };
};

/** 押せないことを読み上げにも示し、押してもキーを使っても切り替わらない。 */
const expectUnavailable = async (pushSwitch: HTMLElement) => {
  const isOn = pushSwitch.matches(':checked');
  expect(pushSwitch).toHaveAttribute('aria-disabled', 'true');
  await userEvent.click(pushSwitch);
  await userEvent.keyboard(' ');
  expect(pushSwitch).toHaveFocus();
  expect(pushSwitch.matches(':checked')).toBe(isOn);
  expect(enablePush).not.toHaveBeenCalled();
};

beforeEach(() => {
  vi.mocked(enablePush).mockReset().mockResolvedValue(ok(undefined));
  vi.mocked(disablePush).mockReset().mockResolvedValue(ok(undefined));
});
afterEach(() => {
  client?.restore();
  client = null;
});

describe('使っているブラウザの状態', () => {
  it(
    '通知の仕組みの無いブラウザでは、非対応と示してスイッチを押せなくする',
    { meta: { criteria: ['settings.push.unsupported'] } },
    async () => {
      for (const [userAgent, label] of [
        [PUSH_USER_AGENTS.chrome, 'このブラウザは非対応'],
        [PUSH_USER_AGENTS.android, '非対応'],
      ] as const) {
        const { section, pushSwitch } = await open({
          userAgent,
          permission: null,
        });

        expect(section.getByText(label, { exact: true })).toBeVisible();
        await expectUnavailable(pushSwitch);
      }
    },
  );

  it(
    '切り替わる対象を、PC ではこのブラウザ、スマホではこの端末と示す',
    { meta: { criteria: ['settings.push.device-label'] } },
    async () => {
      for (const [userAgent, label] of [
        [PUSH_USER_AGENTS.chrome, 'このブラウザ'],
        [PUSH_USER_AGENTS.android, 'この端末'],
      ] as const) {
        const { section, pushSwitch } = await open({ userAgent });

        expect(section.getByText(label, { exact: true })).toBeVisible();
        expect(pushSwitch).not.toHaveAttribute('aria-disabled');
        expect(pushSwitch).toHaveAccessibleDescription(label);
      }

      // 保存したあとも、対象を示したままにする
      const { user, section, pushSwitch } = await open();
      await user.click(pushSwitch);
      expect(await section.findByText('保存しました')).toBeVisible();
      expect(section.getByText('このブラウザ')).toBeVisible();
    },
  );

  it(
    'iPhone でホーム画面に追加していなければ手順を示し、ホーム画面から開けば押せる',
    { meta: { criteria: ['settings.push.iphone-add-first'] } },
    async () => {
      const { section, pushSwitch } = await open({
        userAgent: PUSH_USER_AGENTS.iphone,
        permission: null,
      });
      expect(section.getByText('未追加')).toBeVisible();
      expect(
        section.getAllByRole('listitem').map((step) => step.textContent),
      ).toEqual(['共有', 'ホーム画面に追加', 'シナプレ管理くんを開く']);
      await expectUnavailable(pushSwitch);

      const added = await open({
        userAgent: PUSH_USER_AGENTS.iphone,
        isStandalone: true,
      });
      expect(added.section.queryByText('未追加')).toBeNull();
      expect(added.pushSwitch).not.toHaveAttribute('aria-disabled');
    },
  );

  it(
    'ブロックされていれば、使っているブラウザか端末で許可し直す場所を示してスイッチを押せなくする',
    { meta: { criteria: ['settings.push.blocked'] } },
    async () => {
      const { chrome, macSafari, android, iphone } = PUSH_USER_AGENTS;
      for (const [browser, guide] of [
        [{ userAgent: chrome }, `${window.location.host}通知`],
        [{ userAgent: macSafari }, 'Safari設定Webサイト通知'],
        [{ userAgent: android }, `${window.location.host}権限通知`],
        [
          { userAgent: android, isStandalone: true },
          'Androidの設定アプリシナプレ管理くん通知',
        ],
        [
          { userAgent: iphone, isStandalone: true },
          'iPhoneの設定通知シナプレ管理くん通知を許可',
        ],
      ] as const) {
        const { section, pushSwitch } = await open({
          ...browser,
          permission: 'denied',
        });

        expect(section.getByText('ブロック中')).toBeVisible();
        expect(screen.getByRole('region', { name: NAME })).toHaveTextContent(
          guide,
        );
        await expectUnavailable(pushSwitch);
        expect(pushSwitch).not.toBeChecked();
      }
    },
  );

  it(
    '開いたままブラウザの側で許可し直すと、ブロック中の札が消えて押せるようになる',
    { meta: { criteria: ['settings.push.unblocked'] } },
    async () => {
      const { section, pushSwitch, client } = await open({
        permission: 'denied',
      });
      await expectUnavailable(pushSwitch);

      await act(async () => client.changePermission('granted'));

      expect(section.queryByText('ブロック中')).toBeNull();
      expect(pushSwitch).not.toHaveAttribute('aria-disabled');
    },
  );
});

describe('切り替え', () => {
  it(
    'オンにすると、許可を求めてブラウザを登録し、届け先を保存して、種類のスイッチを並べる',
    { meta: { criteria: ['settings.push.ask-permission'] } },
    async () => {
      const requestPermission = vi
        .fn<() => Promise<NotificationPermission>>()
        .mockResolvedValue('granted');
      const { user, pushSwitch, section, client } = await open({
        requestPermission,
      });
      expect(section.getAllByRole('switch')).toEqual([pushSwitch]);

      await user.click(pushSwitch);

      expect(requestPermission).toHaveBeenCalledTimes(1);
      expect(await section.findByText('保存しました')).toBeVisible();
      expect(pushSwitch).toBeChecked();
      expect(section.getAllByRole('switch')).toHaveLength(12);
      expect(client.isSubscribed()).toBe(true);
      expect(enablePush).toHaveBeenCalledExactlyOnceWith({
        endpoint: 'https://push.example.test/subscription',
        keys: { p256dh: 'BPublicKeyOfThisBrowser', auth: 'authSecret' },
      });
    },
  );

  it(
    '許可を待つ間はオフのまま許可待ちと示し、答えずに閉じると押せるオフに戻る',
    { meta: { criteria: ['settings.push.permission-pending'] } },
    async () => {
      const first = Promise.withResolvers<NotificationPermission>();
      const requestPermission = vi
        .fn<() => Promise<NotificationPermission>>()
        .mockResolvedValue('granted')
        .mockReturnValueOnce(first.promise);
      const { user, pushSwitch, section } = await open({ requestPermission });

      await user.click(pushSwitch);
      expect(section.getByText('許可待ち')).toBeVisible();
      expect(pushSwitch).not.toBeChecked();

      await act(async () => first.resolve('default'));
      expect(section.queryByText('許可待ち')).toBeNull();
      expect(pushSwitch).not.toHaveAttribute('aria-disabled');
      expect(pushSwitch).not.toBeChecked();
      expect(enablePush).not.toHaveBeenCalled();

      await user.click(pushSwitch);
      expect(await section.findByText('保存しました')).toBeVisible();
      expect(pushSwitch).toBeChecked();
    },
  );

  it('許可の小窓を出せなければ、オフに戻して知らせる', async () => {
    const { user, pushSwitch, section } = await open({
      requestPermission: async () => {
        throw new Error('小窓を出せない');
      },
    });

    await user.click(pushSwitch);

    await waitFor(() =>
      expect(section.getByRole('alert')).toHaveTextContent(
        /^プッシュ通知をオンにできませんでした$/,
      ),
    );
    expect(section.queryByText('許可待ち')).toBeNull();
    expect(pushSwitch).not.toBeChecked();
  });

  it('許可が外れると、許可し直してもオンにするまではオフと示す', async () => {
    const { user, pushSwitch, section, client } = await open({
      permission: 'granted',
    });
    await user.click(pushSwitch);
    expect(await section.findByText('保存しました')).toBeVisible();

    await act(async () => client.changePermission('default'));
    await act(async () => client.changePermission('granted'));

    expect(pushSwitch).not.toBeChecked();
  });

  it('許可の小窓でブロックすると、オフのまま許可し直す場所を示す', async () => {
    const { user, pushSwitch, section } = await open({
      requestPermission: async () => 'denied',
    });

    await user.click(pushSwitch);

    expect(await section.findByText('ブロック中')).toBeVisible();
    expect(pushSwitch).not.toBeChecked();
    expect(enablePush).not.toHaveBeenCalled();
  });

  it('オフにすると、届け先を消してブラウザの登録も取り消す', async () => {
    const { user, pushSwitch, section, client } = await open({
      isRegistered: true,
      permission: 'granted',
      isSubscribed: true,
    });
    expect(pushSwitch).toBeChecked();

    await user.click(pushSwitch);

    expect(await section.findByText('保存しました')).toBeVisible();
    expect(pushSwitch).not.toBeChecked();
    expect(disablePush).toHaveBeenCalledTimes(1);
    expect(client.isSubscribed()).toBe(false);
  });

  it(
    'オンの保存に失敗すると、オフに戻して知らせ、もう一度切り替えられる',
    {
      meta: {
        criteria: ['settings.push.save-failure'],
        commonEvidence: ['push-switch-failure'],
      },
    },
    async () => {
      vi.mocked(enablePush).mockResolvedValueOnce(
        err({ message: '内部の事情' }),
      );
      const { user, pushSwitch, section, client } = await open({
        permission: 'granted',
      });

      await user.click(pushSwitch);
      await waitFor(() =>
        expect(section.getByRole('alert')).toHaveTextContent(
          /^プッシュ通知をオンにできませんでした$/,
        ),
      );
      await waitFor(() => expect(pushSwitch).not.toBeChecked());
      expect(client.isSubscribed()).toBe(false);

      await user.click(pushSwitch);
      expect(await section.findByText('保存しました')).toBeVisible();
      expect(pushSwitch).toBeChecked();
      expect(section.getByRole('alert')).toBeEmptyDOMElement();
    },
  );

  it(
    'オフの保存に失敗すると、オンに戻して知らせ、もう一度切り替えられる',
    { meta: { criteria: ['settings.push.save-failure'] } },
    async () => {
      vi.mocked(disablePush).mockResolvedValueOnce(
        err({ message: '内部の事情' }),
      );
      const { user, pushSwitch, section, client } = await open({
        isRegistered: true,
        permission: 'granted',
        isSubscribed: true,
      });

      await user.click(pushSwitch);
      await waitFor(() =>
        expect(section.getByRole('alert')).toHaveTextContent(
          /^プッシュ通知をオフにできませんでした$/,
        ),
      );
      await waitFor(() => expect(pushSwitch).toBeChecked());
      expect(client.isSubscribed()).toBe(true);

      await user.click(pushSwitch);
      expect(await section.findByText('保存しました')).toBeVisible();
      expect(pushSwitch).not.toBeChecked();
    },
  );

  it(
    '保存の応答を待つ間に切り替えても、重ねて送らない',
    { meta: { commonEvidence: ['push-switch-pending'] } },
    async () => {
      const response = Promise.withResolvers<SaveResult>();
      vi.mocked(enablePush).mockReturnValue(response.promise);
      const { user, pushSwitch, section } = await open({
        permission: 'granted',
      });

      await user.click(pushSwitch);
      expect(pushSwitch).toBeChecked();
      await user.click(pushSwitch);
      await user.keyboard(' ');

      expect(pushSwitch).toBeChecked();
      expect(enablePush).toHaveBeenCalledTimes(1);
      expect(disablePush).not.toHaveBeenCalled();

      await act(async () => response.resolve(ok(undefined)));
      expect(await section.findByText('保存しました')).toBeVisible();
    },
  );

  it(
    '利用者を確認できずに保存できなかったときは、失敗にその理由を続けて表示する',
    { meta: { commonEvidence: ['push-switch-viewer'] } },
    async () => {
      const { user, pushSwitch, section } = await open({
        permission: 'granted',
      });
      for (const [reason, message] of [
        ['unavailable', '利用者を確認できませんでした'],
        ['unregistered', 'ユーザー登録が必要です'],
      ] as const) {
        vi.mocked(enablePush).mockResolvedValueOnce(err({ reason, message }));
        await user.click(pushSwitch);
        await waitFor(() =>
          expect(section.getByRole('alert')).toHaveTextContent(
            `プッシュ通知をオンにできませんでした。${message}`,
          ),
        );
        await waitFor(() => expect(pushSwitch).not.toBeChecked());
      }
    },
  );

  it(
    '応答が途切れると裏で送り直し、それでも分からなければ、元に戻して確認できなかったことを知らせる',
    { meta: { commonEvidence: ['push-switch-answer-lost'] } },
    async () => {
      const lost = new Error('Failed to fetch');
      vi.mocked(enablePush).mockRejectedValueOnce(lost);
      const { user, pushSwitch, section } = await open({
        permission: 'granted',
      });
      await user.click(pushSwitch);
      expect(await section.findByText('保存しました')).toBeVisible();
      expect(enablePush).toHaveBeenCalledTimes(2);

      vi.mocked(disablePush).mockRejectedValue(lost);
      await user.click(pushSwitch);
      await waitFor(() =>
        expect(section.getByRole('alert')).toHaveTextContent(
          /^サーバーに接続できず、プッシュ通知をオフにできたか確認できませんでした$/,
        ),
      );
      await waitFor(() => expect(pushSwitch).toBeChecked());

      vi.mocked(disablePush).mockResolvedValue(ok(undefined));
      await user.click(pushSwitch);
      expect(await section.findByText('保存しました')).toBeVisible();
      expect(pushSwitch).not.toBeChecked();
    },
  );

  it('ブラウザへの登録そのものに失敗しても、オフに戻して知らせる', async () => {
    const { user, pushSwitch, section } = await open({
      permission: 'granted',
      subscribeFails: true,
    });

    await user.click(pushSwitch);

    await waitFor(() =>
      expect(section.getByRole('alert')).toHaveTextContent(
        'プッシュ通知をオンにできませんでした',
      ),
    );
    await waitFor(() => expect(pushSwitch).not.toBeChecked());
    expect(enablePush).not.toHaveBeenCalled();
  });
});

describe('開いたときの突き合わせ', () => {
  it('サーバーに届け先があっても、ブラウザの登録が無ければオフと示す', async () => {
    const { pushSwitch } = await open({
      isRegistered: true,
      permission: 'granted',
    });
    expect(pushSwitch).not.toBeChecked();
  });

  it('サーバーに届け先が無いのにブラウザの登録が残っていれば、取り消す', async () => {
    const { client, pushSwitch } = await open({
      permission: 'granted',
      isSubscribed: true,
    });
    expect(client.isSubscribed()).toBe(false);
    expect(pushSwitch).not.toBeChecked();
  });
});
