import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateDiscordDmKind, updateDiscordDmPreference } from '../actions';
import { DiscordDmSection } from './DiscordDmSection';

import { err, ok } from '@/types/result';

import type { ComponentProps } from 'react';
import type { DiscordDmKind } from './schema';

vi.mock('../actions', () => ({
  updateDiscordDmPreference: vi.fn(),
  updateDiscordDmKind: vi.fn(),
}));

type SaveResult = Awaited<ReturnType<typeof updateDiscordDmPreference>>;

const setup = (
  discordDmEnabled: boolean,
  discordDmOptOuts: ComponentProps<
    typeof DiscordDmSection
  >['discordDmOptOuts'] = [],
) => {
  const user = userEvent.setup();
  render(
    <DiscordDmSection
      inputId="dm"
      discordDmEnabled={discordDmEnabled}
      discordDmOptOuts={discordDmOptOuts}
    />,
  );
  return {
    user,
    dmSwitch: screen.getByRole('switch', { name: 'DM通知' }),
    status: screen.getByRole('status'),
  };
};

describe('DiscordDmSection', () => {
  beforeEach(() => {
    vi.mocked(updateDiscordDmPreference).mockReset();
    vi.mocked(updateDiscordDmKind).mockReset();
  });

  it(
    'スイッチは「DM通知」の名前を持ち、保存済みの受信設定をオン・オフの状態で伝える',
    { meta: { criteria: ['settings.a11y.dm-switch'] } },
    () => {
      const { unmount } = render(
        <DiscordDmSection
          inputId="dm"
          discordDmEnabled
          discordDmOptOuts={[]}
        />,
      );
      expect(
        screen.getByRole('switch', { name: 'DM通知', checked: true }),
      ).toBeVisible();
      unmount();

      render(
        <DiscordDmSection
          inputId="dm"
          discordDmEnabled={false}
          discordDmOptOuts={[]}
        />,
      );
      expect(
        screen.getByRole('switch', { name: 'DM通知', checked: false }),
      ).toBeVisible();
    },
  );

  it('画面を開いたまま別の場所で設定が変わり、画面が取り直されたら、いまの設定を示す', () => {
    const { rerender } = render(
      <DiscordDmSection
        inputId="dm"
        discordDmEnabled={false}
        discordDmOptOuts={[]}
      />,
    );

    rerender(
      <DiscordDmSection inputId="dm" discordDmEnabled discordDmOptOuts={[]} />,
    );

    expect(screen.getByRole('switch', { name: 'DM通知' })).toBeChecked();
  });

  it(
    '切り替えるとその場で表示を変え、切り替え先の設定を保存して、保存したことを知らせる',
    {
      meta: {
        criteria: ['settings.dm.toggle-save', 'settings.dm.saved-notice'],
      },
    },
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
    { meta: { criteria: ['settings.dm.pending'] } },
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
    { meta: { criteria: ['settings.dm.save-failure'] } },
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

  it(
    '応答が途切れても、送り直して保存できれば、変えた設定のまま保存できたことを示す',
    { meta: { criteria: ['settings.dm.answer-lost'] } },
    async () => {
      vi.mocked(updateDiscordDmPreference)
        .mockRejectedValueOnce(new Error('Failed to fetch'))
        .mockResolvedValue(ok(undefined));
      const { user, dmSwitch, status } = setup(false);

      await user.click(dmSwitch);

      await waitFor(() => expect(status).not.toBeEmptyDOMElement());
      expect(status).not.toHaveTextContent(/できませんでした/);
      expect(dmSwitch).toBeChecked();
      expect(updateDiscordDmPreference).toHaveBeenCalledTimes(2);
      expect(updateDiscordDmPreference).toHaveBeenLastCalledWith(true);
    },
  );

  it('送り直しても応答が無いときは、元の設定に戻して、確認できなかったことを表示する', async () => {
    vi.mocked(updateDiscordDmPreference).mockRejectedValue(
      new Error('Failed to fetch'),
    );
    const { user, dmSwitch, status } = setup(true);

    await user.click(dmSwitch);

    await waitFor(() =>
      expect(status).toHaveTextContent(
        'サーバーに接続できず、通知の設定を保存できたか確認できませんでした',
      ),
    );
    await waitFor(() => expect(dmSwitch).toBeChecked());
    expect(status).not.toHaveTextContent('Failed to fetch');
  });
});

describe('Discord DM通知の種類ごとの設定', () => {
  beforeEach(() => {
    vi.mocked(updateDiscordDmPreference).mockReset();
    vi.mocked(updateDiscordDmKind).mockReset();
  });

  const kindSwitch = (name: string) => screen.getByRole('switch', { name });
  /** 立場ごとの見出しと、その下のスイッチの名前・状態 */
  const shownKinds = () =>
    screen.queryAllByRole('heading', { level: 4 }).map((heading) => [
      heading.textContent,
      within(screen.getByRole('region', { name: heading.textContent ?? '' }))
        .getAllByRole('switch')
        .map((input) => [
          document.getElementById(input.getAttribute('aria-labelledby') ?? '')
            ?.textContent,
          input.matches(':checked'),
        ]),
    ]);

  it(
    '全体がオンのときだけ、参加と主催の見出しの下に種類が並び、受け取らないと決めた種類だけがオフになっている',
    {
      meta: {
        criteria: ['settings.dm.kinds-shown', 'settings.a11y.dm-kind-switches'],
      },
    },
    async () => {
      vi.mocked(updateDiscordDmPreference).mockResolvedValue(ok(undefined));
      const { user, dmSwitch } = setup(false, ['SESSION_HOUR_BEFORE']);
      expect(shownKinds()).toEqual([]);
      expect(screen.getAllByRole('switch')).toEqual([dmSwitch]);

      await user.click(dmSwitch);

      expect(shownKinds()).toEqual([
        [
          '参加するセッション',
          [
            ['セッションの開始 前日', true],
            ['セッションの開始 1時間前', false],
            ['スケジュールの未提出 毎日 20:00', true],
          ],
        ],
        ['主催するセッション', [['日程の確定待ち 毎日 20:00', true]]],
      ]);
      for (const name of [
        'セッションの開始 前日',
        'セッションの開始 1時間前',
        'スケジュールの未提出 毎日 20:00',
        '日程の確定待ち 毎日 20:00',
      ])
        expect(kindSwitch(name)).toBeVisible();
    },
  );

  it(
    '種類を切り替えるとその場で表示を変え、その種類だけを保存して、保存したことを知らせる',
    { meta: { criteria: ['settings.dm.kind-save'] } },
    async () => {
      const response = Promise.withResolvers<SaveResult>();
      vi.mocked(updateDiscordDmKind).mockReturnValueOnce(response.promise);
      const { user, dmSwitch, status } = setup(true);
      const hourBefore = kindSwitch('セッションの開始 1時間前');

      await user.click(hourBefore);

      expect(updateDiscordDmKind).toHaveBeenCalledExactlyOnceWith({
        kind: 'SESSION_HOUR_BEFORE',
        enabled: false,
      });
      expect(hourBefore).not.toBeChecked();
      expect(status).toBeEmptyDOMElement();

      response.resolve(ok(undefined));
      await waitFor(() => expect(status).toHaveTextContent('保存しました'));
      expect(hourBefore).not.toBeChecked();
      for (const name of [
        'セッションの開始 前日',
        'スケジュールの未提出 毎日 20:00',
        '日程の確定待ち 毎日 20:00',
      ])
        expect(kindSwitch(name)).toBeChecked();
      expect(dmSwitch).toBeChecked();
      expect(updateDiscordDmPreference).not.toHaveBeenCalled();
    },
  );

  it('1つの種類の保存を待っている間も、ほかの種類を切り替えられる', async () => {
    const first = Promise.withResolvers<SaveResult>();
    vi.mocked(updateDiscordDmKind)
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(ok(undefined));
    const { user } = setup(true);
    const dayBefore = kindSwitch('セッションの開始 前日');
    const notConfirmed = kindSwitch('日程の確定待ち 毎日 20:00');

    await user.click(dayBefore);
    await user.click(notConfirmed);

    expect(updateDiscordDmKind).toHaveBeenLastCalledWith({
      kind: 'DATE_NOT_CONFIRMED',
      enabled: false,
    });
    first.resolve(err({ message: '通知の設定を保存できませんでした' }));
    await waitFor(() => expect(dayBefore).toBeChecked());
    expect(notConfirmed).not.toBeChecked();
  });

  const KIND_NAMES = [
    'セッションの開始 前日',
    'セッションの開始 1時間前',
    'スケジュールの未提出 毎日 20:00',
    '日程の確定待ち 毎日 20:00',
  ];
  const rowOf = (input: HTMLElement) => {
    const row = screen
      .getAllByRole('listitem')
      .find((item) => item.contains(input));
    if (isNil(row)) throw new Error('スイッチの行がありません');
    return within(row);
  };

  it(
    '保存に失敗すると、その種類だけが最後に保存した設定に戻って行に失敗を表示し、もう一度切り替えて保存できる',
    {
      meta: {
        criteria: ['settings.dm.kind-save-failure'],
        commonEvidence: ['settings-dm-kind-failure'],
      },
    },
    async () => {
      const { user, status } = setup(true);
      for (const name of KIND_NAMES) {
        const input = kindSwitch(name);
        const row = rowOf(input);
        vi.mocked(updateDiscordDmKind).mockResolvedValueOnce(
          err({ message: '通知の設定を保存できませんでした' }),
        );
        await user.click(input);
        await waitFor(() =>
          expect(row.getByRole('alert')).toHaveTextContent(
            '通知の設定を保存できませんでした',
          ),
        );
        await waitFor(() => expect(input).toBeChecked());
        expect(status).toBeEmptyDOMElement();
        expect(screen.getAllByRole('switch', { checked: true })).toHaveLength(
          5,
        );
      }

      const last = kindSwitch('日程の確定待ち 毎日 20:00');
      vi.mocked(updateDiscordDmKind).mockResolvedValueOnce(ok(undefined));
      await user.click(last);
      await waitFor(() => expect(status).toHaveTextContent('保存しました'));
      expect(rowOf(last).queryByRole('alert')).toBeNull();
      expect(last).not.toBeChecked();
    },
  );

  it(
    '利用者を確認できなければその理由を、送り直しても応答が無ければ確認できなかったことを、行に表示する',
    {
      meta: {
        criteria: ['settings.dm.no-answer'],
        commonEvidence: ['settings-dm-kind-reason'],
      },
    },
    async () => {
      const { user } = setup(true);
      for (const name of KIND_NAMES) {
        const input = kindSwitch(name);
        for (const [respond, shown] of [
          [
            async () =>
              err({
                reason: 'unavailable' as const,
                message: '利用者を確認できませんでした',
              }),
            '通知の設定を保存できませんでした。利用者を確認できませんでした',
          ],
          [
            async () =>
              err({
                reason: 'unregistered' as const,
                message: '利用者の登録を完了してください',
              }),
            '通知の設定を保存できませんでした。利用者の登録を完了してください',
          ],
          [
            async () => {
              throw new Error('Failed to fetch');
            },
            'サーバーに接続できず、通知の設定を保存できたか確認できませんでした',
          ],
        ] as const) {
          vi.mocked(updateDiscordDmKind).mockImplementation(respond);
          await user.click(input);
          await waitFor(() =>
            expect(rowOf(input).getByRole('alert')).toHaveTextContent(shown),
          );
          await waitFor(() => expect(input).toBeChecked());
        }
      }
      expect(screen.queryByText(/Failed to fetch/)).toBeNull();
    },
  );

  it(
    '保存を待っている間に同じ種類をもう一度押しても、送らず表示も変えない',
    { meta: { commonEvidence: ['settings-dm-kind-pending'] } },
    async () => {
      const { user } = setup(true);
      for (const name of KIND_NAMES) {
        const response = Promise.withResolvers<SaveResult>();
        vi.mocked(updateDiscordDmKind)
          .mockReset()
          .mockReturnValueOnce(response.promise);
        const input = kindSwitch(name);

        await user.click(input);
        await user.click(input);
        await user.keyboard(' ');

        expect(updateDiscordDmKind).toHaveBeenCalledTimes(1);
        expect(input).not.toBeChecked();
        expect(input).toHaveFocus();
        response.resolve(ok(undefined));
        await waitFor(() =>
          expect(screen.getByRole('status')).toHaveTextContent('保存しました'),
        );
      }
    },
  );

  /** 1つの種類のスイッチが、その種類の保存と結果の表示につながっていることを確かめる */
  const expectKindWiring = async (name: string, kind: DiscordDmKind) => {
    const response = Promise.withResolvers<SaveResult>();
    vi.mocked(updateDiscordDmKind)
      .mockReturnValueOnce(response.promise)
      .mockRejectedValue(new Error('Failed to fetch'));
    const { user } = setup(true);
    const input = kindSwitch(name);

    await user.click(input);
    await user.click(input);
    expect(updateDiscordDmKind).toHaveBeenCalledExactlyOnceWith({
      kind,
      enabled: false,
    });
    expect(input).not.toBeChecked();

    response.reject(new Error('Failed to fetch'));
    await waitFor(() =>
      expect(rowOf(input).getByRole('alert')).toHaveTextContent(
        'サーバーに接続できず、通知の設定を保存できたか確認できませんでした',
      ),
    );
    await waitFor(() => expect(input).toBeChecked());
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  };

  it(
    '「セッションの開始 前日」のスイッチは、その種類の失敗を行に出して元に戻す',
    { meta: { commonEvidence: ['settings-dm-kind-wiring-day-before'] } },
    () => expectKindWiring('セッションの開始 前日', 'SESSION_DAY_BEFORE'),
  );

  it(
    '「セッションの開始 1時間前」のスイッチは、その種類の失敗を行に出して元に戻す',
    { meta: { commonEvidence: ['settings-dm-kind-wiring-hour-before'] } },
    () => expectKindWiring('セッションの開始 1時間前', 'SESSION_HOUR_BEFORE'),
  );

  it(
    '「スケジュールの未提出 毎日 20:00」のスイッチは、その種類の失敗を行に出して元に戻す',
    { meta: { commonEvidence: ['settings-dm-kind-wiring-not-submitted'] } },
    () =>
      expectKindWiring(
        'スケジュールの未提出 毎日 20:00',
        'SCHEDULE_NOT_SUBMITTED',
      ),
  );

  it(
    '「日程の確定待ち 毎日 20:00」のスイッチは、その種類の失敗を行に出して元に戻す',
    { meta: { commonEvidence: ['settings-dm-kind-wiring-not-confirmed'] } },
    () => expectKindWiring('日程の確定待ち 毎日 20:00', 'DATE_NOT_CONFIRMED'),
  );

  it('全体をオフにしてからオンに戻しても、種類の設定は切り替えたまま残る', async () => {
    vi.mocked(updateDiscordDmPreference).mockResolvedValue(ok(undefined));
    vi.mocked(updateDiscordDmKind).mockResolvedValue(ok(undefined));
    const { user, dmSwitch, status } = setup(true);
    await user.click(kindSwitch('セッションの開始 前日'));
    await waitFor(() => expect(status).toHaveTextContent('保存しました'));

    await user.click(dmSwitch);
    await waitFor(() => expect(status).toHaveTextContent('保存しました'));
    expect(screen.getAllByRole('switch')).toEqual([dmSwitch]);
    await user.click(dmSwitch);

    expect(kindSwitch('セッションの開始 前日')).not.toBeChecked();
    expect(kindSwitch('セッションの開始 1時間前')).toBeChecked();
  });
});
