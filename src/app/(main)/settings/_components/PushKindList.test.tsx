import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockPushClient } from '../../../../../.storybook/mocks/pushClient';
import { disablePush, enablePush, updatePushKind } from '../pushActions';
import { PushSection } from './PushSection';

import { err, ok } from '@/types/result';

import type { NotificationKind } from './notificationKinds';

vi.mock('../pushActions', () => ({
  enablePush: vi.fn(),
  disablePush: vi.fn(),
  updatePushKind: vi.fn(),
}));

type SaveResult = Awaited<ReturnType<typeof updatePushKind>>;

const FAILED = '通知の設定を保存できませんでした';
const UNCONFIRMED =
  'サーバーに接続できず、通知の設定を保存できたか確認できませんでした';

let client: ReturnType<typeof mockPushClient>;

const kindSwitch = (name: string) => screen.getByRole('switch', { name });
const status = () => screen.getByRole('status');
/** スイッチのある行 */
const rowOf = (input: HTMLElement) => {
  const row = screen
    .getAllByRole('listitem')
    .find((item) => item.contains(input));
  if (isNil(row)) throw new Error('スイッチの行がありません');
  return within(row);
};

/** このブラウザでオンにしてある欄を開く。 */
const open = async (pushOptOuts: NotificationKind[] = []) => {
  const user = userEvent.setup();
  await act(async () => {
    render(<PushSection isPushRegistered pushOptOuts={pushOptOuts} />);
  });
  return { user, pushSwitch: kindSwitch('プッシュ通知') };
};

beforeEach(() => {
  client = mockPushClient({ permission: 'granted', isSubscribed: true });
  vi.mocked(enablePush).mockReset().mockResolvedValue(ok(undefined));
  vi.mocked(disablePush).mockReset().mockResolvedValue(ok(undefined));
  vi.mocked(updatePushKind).mockReset().mockResolvedValue(ok(undefined));
});
afterEach(() => client.restore());

describe('プッシュ通知の種類ごとの設定', () => {
  it(
    '立場ごとの見出しの下に種類が並び、受け取らないと決めた種類だけがオフだと伝わる',
    { meta: { criteria: ['settings.push.a11y-switches'] } },
    async () => {
      const { pushSwitch } = await open(['SESSION_CHANGE', 'FEEDBACK']);

      expect(pushSwitch).toBeChecked();
      const shown = screen
        .getAllByRole('heading', { level: 3 })
        .map(({ textContent }) => [
          textContent,
          within(screen.getByRole('region', { name: textContent }))
            .getAllByRole('switch')
            .map((input) => [
              document.getElementById(
                input.getAttribute('aria-labelledby') ?? '',
              )?.textContent,
              input.matches(':checked'),
            ]),
        ]);
      expect(shown).toEqual([
        [
          '参加するセッション',
          [
            ['参加・招待', true],
            ['スケジュール・キャラシの依頼', true],
            ['日程の確定・中止', true],
            ['シナリオ・GMの変更', false],
            ['プレイ動画の登録', true],
            ['セッションの開始 前日', true],
            ['セッションの開始 1時間前', true],
            ['スケジュールの未提出 毎日 20:00', true],
          ],
        ],
        [
          '主催するセッション',
          [
            ['参加申請・辞退', true],
            ['日程の確定待ち 毎日 20:00', true],
          ],
        ],
        ['フィードバック', [['運営の対応・コメント', false]]],
      ]);
    },
  );

  it(
    '種類を切り替えるとその場で表示を変え、その種類だけを保存して、保存したことを知らせる',
    { meta: { criteria: ['settings.push.kind-save'] } },
    async () => {
      const response = Promise.withResolvers<SaveResult>();
      vi.mocked(updatePushKind).mockReturnValueOnce(response.promise);
      const { user } = await open();
      const video = kindSwitch('プレイ動画の登録');

      await user.click(video);

      expect(updatePushKind).toHaveBeenCalledExactlyOnceWith({
        kind: 'VIDEO',
        enabled: false,
      });
      expect(video).not.toBeChecked();
      expect(status()).not.toHaveTextContent('保存しました');

      response.resolve(ok(undefined));
      await waitFor(() => expect(status()).toHaveTextContent('保存しました'));
      expect(video).not.toBeChecked();
      expect(screen.getAllByRole('switch', { checked: true })).toHaveLength(11);
      expect(enablePush).not.toHaveBeenCalled();
      expect(disablePush).not.toHaveBeenCalled();
    },
  );

  it('全体と種類のどちらかを操作し始めると、もう片方の「保存しました」を消す', async () => {
    const kindResponse = Promise.withResolvers<SaveResult>();
    const { user, pushSwitch } = await open();
    await user.click(pushSwitch);
    await waitFor(() => expect(status()).toHaveTextContent('保存しました'));
    await user.click(pushSwitch);
    await waitFor(() => expect(pushSwitch).toBeChecked());
    await waitFor(() => expect(status()).toHaveTextContent('保存しました'));

    vi.mocked(updatePushKind).mockReturnValueOnce(kindResponse.promise);
    await user.click(kindSwitch('参加・招待'));
    expect(status()).not.toHaveTextContent('保存しました');
    kindResponse.resolve(ok(undefined));
    await waitFor(() => expect(status()).toHaveTextContent('保存しました'));

    const switchResponse = Promise.withResolvers<SaveResult>();
    vi.mocked(disablePush).mockReturnValueOnce(switchResponse.promise);
    await user.click(pushSwitch);
    expect(status()).not.toHaveTextContent('保存しました');
    switchResponse.resolve(ok(undefined));
    await waitFor(() => expect(status()).toHaveTextContent('保存しました'));
  });

  it('全体をオフにしてからオンに戻しても、種類の設定は切り替えたまま残る', async () => {
    const { user, pushSwitch } = await open();
    await user.click(kindSwitch('参加申請・辞退'));
    await waitFor(() => expect(status()).toHaveTextContent('保存しました'));

    await user.click(pushSwitch);
    await waitFor(() =>
      expect(screen.getAllByRole('switch')).toEqual([pushSwitch]),
    );
    await waitFor(() => expect(status()).toHaveTextContent('保存しました'));
    await user.click(pushSwitch);

    expect(
      await screen.findByRole('switch', { name: '参加申請・辞退' }),
    ).not.toBeChecked();
    expect(kindSwitch('参加・招待')).toBeChecked();
  });

  it(
    '保存に失敗すると、その種類だけが最後に保存した設定に戻って行に失敗を表示し、もう一度切り替えて保存できる',
    {
      meta: {
        criteria: ['settings.push.kind-save-failure'],
        commonEvidence: ['settings-push-kind-failure'],
      },
    },
    async () => {
      const { user } = await open();
      const application = kindSwitch('参加申請・辞退');
      // 開いたときの設定ではなく、最後に保存した設定へ戻ることを確かめる
      await user.click(application);
      await waitFor(() => expect(status()).toHaveTextContent('保存しました'));

      vi.mocked(updatePushKind).mockResolvedValueOnce(
        err({ message: '内部の事情' }),
      );
      await user.click(application);
      await waitFor(() =>
        expect(rowOf(application).getByRole('alert')).toHaveTextContent(FAILED),
      );
      await waitFor(() => expect(application).not.toBeChecked());
      expect(screen.queryByText(/内部の事情/)).toBeNull();
      expect(status()).not.toHaveTextContent('保存しました');
      expect(screen.getAllByRole('switch', { checked: true })).toHaveLength(11);

      await user.click(application);
      await waitFor(() => expect(status()).toHaveTextContent('保存しました'));
      expect(rowOf(application).queryByRole('alert')).toBeNull();
      expect(application).toBeChecked();
    },
  );

  it(
    '利用者を確認できずに保存できなかったときは、行の失敗にその理由を続けて表示する',
    { meta: { commonEvidence: ['settings-push-kind-reason'] } },
    async () => {
      const { user } = await open();
      const feedback = kindSwitch('運営の対応・コメント');
      for (const [reason, message] of [
        ['unavailable', '利用者を確認できませんでした'],
        ['unregistered', 'ユーザー登録が必要です'],
      ] as const) {
        vi.mocked(updatePushKind).mockResolvedValueOnce(
          err({ reason, message }),
        );
        await user.click(feedback);
        await waitFor(() =>
          expect(rowOf(feedback).getByRole('alert')).toHaveTextContent(
            `${FAILED}。${message}`,
          ),
        );
        await waitFor(() => expect(feedback).toBeChecked());
      }
    },
  );

  /** 1つの種類のスイッチが、その種類の保存と結果の表示につながっていることを確かめる */
  const expectKindWiring = async (name: string, kind: NotificationKind) => {
    const response = Promise.withResolvers<SaveResult>();
    vi.mocked(updatePushKind)
      .mockReturnValueOnce(response.promise)
      .mockRejectedValue(new Error('Failed to fetch'));
    const { user } = await open();
    const input = kindSwitch(name);

    // 保存の応答を待つ間に押しても、重ねて送らない
    await user.click(input);
    await user.click(input);
    await user.keyboard(' ');
    expect(updatePushKind).toHaveBeenCalledExactlyOnceWith({
      kind,
      enabled: false,
    });
    expect(input).not.toBeChecked();
    expect(input).toHaveFocus();

    response.reject(new Error('Failed to fetch'));
    await waitFor(() =>
      expect(rowOf(input).getByRole('alert')).toHaveTextContent(UNCONFIRMED),
    );
    await waitFor(() => expect(input).toBeChecked());
    expect(screen.queryByText(/Failed to fetch/)).toBeNull();
  };

  it(
    '「参加・招待」のスイッチは、その種類を1回だけ送り、結果が分からなければ行に出して元に戻す',
    { meta: { commonEvidence: ['settings-push-kind-wiring-participation'] } },
    () => expectKindWiring('参加・招待', 'PARTICIPATION'),
  );

  it(
    '「スケジュール・キャラシの依頼」のスイッチは、その種類を1回だけ送り、結果が分からなければ行に出して元に戻す',
    { meta: { commonEvidence: ['settings-push-kind-wiring-session-request'] } },
    () => expectKindWiring('スケジュール・キャラシの依頼', 'SESSION_REQUEST'),
  );

  it(
    '「日程の確定・中止」のスイッチは、その種類を1回だけ送り、結果が分からなければ行に出して元に戻す',
    { meta: { commonEvidence: ['settings-push-kind-wiring-date-decision'] } },
    () => expectKindWiring('日程の確定・中止', 'DATE_DECISION'),
  );

  it(
    '「シナリオ・GMの変更」のスイッチは、その種類を1回だけ送り、結果が分からなければ行に出して元に戻す',
    { meta: { commonEvidence: ['settings-push-kind-wiring-session-change'] } },
    () => expectKindWiring('シナリオ・GMの変更', 'SESSION_CHANGE'),
  );

  it(
    '「プレイ動画の登録」のスイッチは、その種類を1回だけ送り、結果が分からなければ行に出して元に戻す',
    { meta: { commonEvidence: ['settings-push-kind-wiring-video'] } },
    () => expectKindWiring('プレイ動画の登録', 'VIDEO'),
  );

  it(
    '「セッションの開始 前日」のスイッチは、その種類を1回だけ送り、結果が分からなければ行に出して元に戻す',
    { meta: { commonEvidence: ['settings-push-kind-wiring-day-before'] } },
    () => expectKindWiring('セッションの開始 前日', 'SESSION_DAY_BEFORE'),
  );

  it(
    '「セッションの開始 1時間前」のスイッチは、その種類を1回だけ送り、結果が分からなければ行に出して元に戻す',
    { meta: { commonEvidence: ['settings-push-kind-wiring-hour-before'] } },
    () => expectKindWiring('セッションの開始 1時間前', 'SESSION_HOUR_BEFORE'),
  );

  it(
    '「スケジュールの未提出 毎日 20:00」のスイッチは、その種類を1回だけ送り、結果が分からなければ行に出して元に戻す',
    { meta: { commonEvidence: ['settings-push-kind-wiring-not-submitted'] } },
    () =>
      expectKindWiring(
        'スケジュールの未提出 毎日 20:00',
        'SCHEDULE_NOT_SUBMITTED',
      ),
  );

  it(
    '「参加申請・辞退」のスイッチは、その種類を1回だけ送り、結果が分からなければ行に出して元に戻す',
    { meta: { commonEvidence: ['settings-push-kind-wiring-application'] } },
    () => expectKindWiring('参加申請・辞退', 'APPLICATION'),
  );

  it(
    '「日程の確定待ち 毎日 20:00」のスイッチは、その種類を1回だけ送り、結果が分からなければ行に出して元に戻す',
    { meta: { commonEvidence: ['settings-push-kind-wiring-not-confirmed'] } },
    () => expectKindWiring('日程の確定待ち 毎日 20:00', 'DATE_NOT_CONFIRMED'),
  );

  it(
    '「運営の対応・コメント」のスイッチは、その種類を1回だけ送り、結果が分からなければ行に出して元に戻す',
    { meta: { commonEvidence: ['settings-push-kind-wiring-feedback'] } },
    () => expectKindWiring('運営の対応・コメント', 'FEEDBACK'),
  );
});
