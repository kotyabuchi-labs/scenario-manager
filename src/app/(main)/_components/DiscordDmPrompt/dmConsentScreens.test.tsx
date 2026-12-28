import { composeStories } from '@storybook/react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerDiscordDm } from './actions';
import { DiscordDmPrompt } from './DiscordDmPrompt';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { registerUser } from '@/components/blocks/SignupModal/actions';
import * as signupStories from '@/components/blocks/SignupModal/SignupModal.stories';
import { err, ok } from '@/types/result';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('./actions', () => ({ answerDiscordDm: vi.fn() }));
vi.mock('@/components/blocks/SignupModal/actions', () => ({
  registerUser: vi.fn(),
}));

const { Step3Default } = composeStories(signupStories);
const Prompt = () => <DiscordDmPrompt userId="user-1" needsAnswer />;

/** DM 通知の確認を出す画面。約束がどちらの画面にも当てはまるので、1つのテストで両方を順に確かめる。 */
const SCREENS = [
  {
    title: 'プロフィール設定',
    Screen: Step3Default,
    sentAnswer: () =>
      vi.mocked(registerUser).mock.lastCall?.[0].discordDmEnabled,
  },
  {
    title: 'Discordの通知',
    Screen: Prompt,
    sentAnswer: () => vi.mocked(answerDiscordDm).mock.lastCall?.[0].enabled,
  },
] as const;

const forEachScreen = async (
  check: (
    dialog: HTMLElement,
    screenCase: (typeof SCREENS)[number],
  ) => Promise<void> | void,
) => {
  for (const screenCase of SCREENS) {
    const { Screen, title } = screenCase;
    const { unmount } = render(<Screen />);
    const dialog = await screen.findByRole('dialog', { name: title });
    // 開いた少しあとに質問へフォーカスが移るので、操作する前に待つ
    await waitFor(() =>
      expect(within(dialog).getByRole('heading', { level: 3 })).toHaveFocus(),
    );
    await check(dialog, screenCase);
    unmount();
  }
};

describe('新規登録と登録済みの人への DM 通知の確認', () => {
  beforeEach(() => {
    mockVisibleClientRects();
    vi.mocked(registerUser).mockReset();
    vi.mocked(answerDiscordDm).mockReset();
    vi.mocked(registerUser).mockResolvedValue({
      success: true,
      userId: 'user-1',
    });
    vi.mocked(answerDiscordDm).mockResolvedValue(ok(undefined));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it(
    '届くお知らせの3種類と、届く時刻を表示する',
    { meta: { criteria: ['auth.dm.explanation'] } },
    async () => {
      await forEachScreen((dialog) => {
        const notices = within(
          within(dialog).getByRole('list', { name: 'DMで届くお知らせ' }),
        ).getAllByRole('listitem');
        expect(notices).toHaveLength(3);
        expect(notices[0]).toHaveTextContent(
          /スケジュール提出のリマインド.*20時/,
        );
        expect(notices[1]).toHaveTextContent(
          /日程確定のリマインド.*GMと作成者に20時/,
        );
        expect(notices[2]).toHaveTextContent(
          /セッション開始前のお知らせ.*前日と1時間前/,
        );
      });
    },
  );

  it(
    '受け取らなくてもアプリの機能を使えることを表示する',
    { meta: { criteria: ['auth.dm.optional-consent'] } },
    async () => {
      await forEachScreen((dialog) => {
        expect(dialog).toHaveTextContent(
          '受け取らなくても、アプリはすべての機能を使えます。',
        );
      });
    },
  );

  it(
    '設定の「通知」であとから変えられることを表示する',
    { meta: { criteria: ['auth.dm.change-later'] } },
    async () => {
      await forEachScreen((dialog) => {
        expect(dialog).toHaveTextContent(
          'あとから設定の「通知」でいつでも切り替えられます。',
        );
      });
    },
  );

  it(
    'Discord のプライバシー設定によっては DM が届かないことを表示する',
    { meta: { criteria: ['auth.dm.delivery-caveat'] } },
    async () => {
      await forEachScreen((dialog) => {
        expect(dialog).toHaveTextContent(
          'Discordのプライバシー設定によっては、DMが届かないことがあります。',
        );
      });
    },
  );

  it(
    '2つの回答は表示と同じ名前を持ち、キーボードだけでどちらも選べる',
    { meta: { criteria: ['auth.a11y.dm-dialog'] } },
    async () => {
      const answers = [
        { name: '受け取らない', enabled: false },
        { name: '受け取る', enabled: true },
      ];
      for (const { name, enabled } of answers) {
        await forEachScreen(async (dialog, { sentAnswer }) => {
          const user = userEvent.setup();
          const button = within(dialog).getByRole('button', { name });
          expect(button.textContent).toBe(name);

          const stops = within(dialog).getAllByRole('button').length;
          for (let i = 0; i < stops && document.activeElement !== button; i++)
            await user.tab();
          expect(button).toHaveFocus();
          await user.keyboard('{Enter}');

          await waitFor(() => expect(sentAnswer()).toBe(enabled));
        });
      }
    },
  );

  it(
    '回答を保存できなかったことを、読み上げられる警告で知らせる',
    { meta: { criteria: ['auth.a11y.dm-error'] } },
    async () => {
      vi.mocked(registerUser).mockResolvedValue({
        success: false,
        error: '保存の失敗',
      });
      vi.mocked(answerDiscordDm).mockResolvedValue(
        err({ reason: 'failed', message: '保存の失敗' }),
      );

      await forEachScreen(async (dialog) => {
        const user = userEvent.setup();
        await user.click(
          within(dialog).getByRole('button', { name: '受け取る' }),
        );
        expect(await within(dialog).findByRole('alert')).toHaveTextContent(
          '保存の失敗',
        );
      });
    },
  );
});
