import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createParticipant, createUser } from '../../../__mocks__/sessionMocks';
import { savePlayerSlotsAction } from '../../actions';
import {
  PLAYER_SLOTS_CONFLICT_MESSAGE,
  PLAYER_SLOTS_FAILED_MESSAGE,
} from '../../messages';
import { ParticipantsSection } from './ParticipantsSection';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { err, ok } from '@/types/result';

import type { ComponentProps } from 'react';

vi.mock('../../actions', () => ({ savePlayerSlotsAction: vi.fn() }));
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => '/sessions/session-1',
  useSearchParams: () => new URLSearchParams(),
}));

const member = (
  userId: string,
  participantType: 'KEEPER' | 'PLAYER' | 'SPECTATOR',
  playerSlot: number | null = null,
) =>
  createParticipant({
    userId,
    participantType,
    playerSlot,
    user: createUser({ userId, userName: userId, nickname: userId }),
  });

const gm = member('GMの人', 'KEEPER');
const amemiya = member('雨宮', 'PLAYER', 2);
const kuro = member('kuro', 'PLAYER', 1);
const shiomi = member('潮見', 'PLAYER');
const participants = [gm, amemiya, kuro, shiomi, member('観戦者', 'SPECTATOR')];

type SectionProps = Partial<ComponentProps<typeof ParticipantsSection>>;

const Section = (props: SectionProps) => (
  <JotaiProvider>
    <SystemMessage />
    <AuthPromptProvider>
      <ParticipantsSection
        participants={participants}
        userRole="manager"
        currentUserId="GMの人"
        maxPlayer={5}
        fullSeatLabel={null}
        onEditCapacity={() => {}}
        remainingSeatCount={1}
        canAssignPlayerSlots
        creatorUserId="GMの人"
        keeperUserId="GMの人"
        sessionId="session-1"
        sessionPhase="RECRUITING"
        {...props}
      />
    </AuthPromptProvider>
  </JotaiProvider>
);

const slotSelect = (name: string) =>
  screen.getByRole('combobox', { name: `${name}さんが担当するPC` });

const card = (name: string) => {
  const item = screen
    .getAllByRole('listitem')
    .find((element) => within(element).queryByText(name));
  if (!item) throw new Error(`${name}のカードがありません`);
  return within(item);
};

const choose = async (name: string, option: RegExp) => {
  await userEvent.click(slotSelect(name));
  await userEvent.click(await screen.findByRole('option', { name: option }));
};

const saved = (assignments: Record<string, number>) =>
  expect.toSatisfy(
    (slots: { userId: string; slot: number }[]) =>
      JSON.stringify(
        slots.map(({ userId, slot }) => `${userId}:${slot}`).sort(),
      ) ===
      JSON.stringify(
        Object.entries(assignments)
          .map(([userId, slot]) => `${userId}:${slot}`)
          .sort(),
      ),
  );

/** 保存の応答を、テストが返すまで待たせる。終わらない保存を残すと、ほかのテストの表示の更新も止まる */
const holdSave = () => {
  const { promise, resolve } =
    Promise.withResolvers<Awaited<ReturnType<typeof savePlayerSlotsAction>>>();
  vi.mocked(savePlayerSlotsAction).mockReturnValueOnce(promise);
  return () => act(async () => resolve(ok(undefined)));
};

beforeEach(() => {
  vi.mocked(savePlayerSlotsAction).mockReset().mockResolvedValue(ok(undefined));
});

describe('PC 番号を選べる人', () => {
  it(
    '番号を選ぶ欄は進行役にだけ出る',
    { meta: { criteria: ['sessions.pc-numbers.access.select-hidden'] } },
    () => {
      const { rerender } = render(<Section />);
      expect(screen.getAllByRole('combobox')).toHaveLength(3);

      // GM がいる卓に PL として参加している作成者
      rerender(<Section currentUserId="雨宮" canAssignPlayerSlots={false} />);
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      for (const viewer of ['kuro', '観戦者', null]) {
        rerender(
          <Section
            userRole={viewer === null ? 'guest' : 'participant'}
            currentUserId={viewer}
            canAssignPlayerSlots={false}
          />,
        );
        expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      }
    },
  );

  it(
    '番号を割り当てられたプレイヤーには、自分のカードにだけ番号が出る',
    { meta: { criteria: ['sessions.pc-numbers.access.own-shown'] } },
    () => {
      render(
        <Section
          participants={[gm, amemiya, { ...kuro, playerSlot: null }, shiomi]}
          userRole="participant"
          currentUserId="雨宮"
          canAssignPlayerSlots={false}
        />,
      );
      expect(screen.getAllByText(/^PC\d$/)).toHaveLength(1);
      expect(card('雨宮').getByText('PC2')).toBeVisible();
    },
  );

  it(
    '終わったセッションでは欄を出さず、進行役と本人に割り当て済みの番号を文字で出す',
    { meta: { criteria: ['sessions.pc-numbers.assign.ended'] } },
    () => {
      const { rerender } = render(<Section sessionPhase="COMPLETED" />);
      for (const sessionPhase of ['COMPLETED', 'CANCELLED'] as const) {
        rerender(<Section sessionPhase={sessionPhase} />);
        expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
        expect(card('雨宮').getByText('PC2')).toBeVisible();
        expect(card('kuro').getByText('PC1')).toBeVisible();
      }
      rerender(
        <Section
          sessionPhase="COMPLETED"
          participants={[gm, amemiya, { ...kuro, playerSlot: null }]}
          userRole="participant"
          currentUserId="雨宮"
          canAssignPlayerSlots={false}
        />,
      );
      expect(card('雨宮').getByText('PC2')).toBeVisible();
    },
  );
});

describe('PC 番号の欄', () => {
  it(
    '確定したプレイヤーと空いている席の合計までの番号が並び、ほかの人が担当している番号に名前を添える',
    { meta: { criteria: ['sessions.pc-numbers.assign.options'] } },
    async () => {
      const { rerender } = render(<Section />);
      await userEvent.click(slotSelect('雨宮'));
      expect(
        (await screen.findAllByRole('option')).map(
          (option) => option.textContent,
        ),
      ).toEqual(['自動', 'PC1kuroが担当', 'PC2', 'PC3', 'PC4']);

      rerender(<Section maxPlayer={0} remainingSeatCount={null} />);
      expect(screen.getAllByRole('option')).toHaveLength(9);
    },
  );

  it(
    '番号がDiscordの権限と共通であることと、見える人を進行役に示す',
    { meta: { criteria: ['sessions.pc-numbers.assign.badges'] } },
    () => {
      const { rerender } = render(<Section />);
      const hint = 'GMと本人だけに表示';
      expect(screen.getByText(hint)).toBeVisible();
      expect(slotSelect('潮見')).toHaveAccessibleDescription(
        expect.stringMatching(
          /担当PC（Discordの権限と共通）\s*GMと本人だけに表示/,
        ),
      );

      rerender(<Section userRole="participant" canAssignPlayerSlots={false} />);
      expect(screen.queryByText(hint)).not.toBeInTheDocument();
    },
  );

  it(
    '重ならない番号を選ぶと、応答を待たずに表示し、全員分をまとめて保存する',
    {
      meta: { criteria: ['sessions.pc-numbers.assign.save#shown-at-once'] },
    },
    async () => {
      const finishSave = holdSave();
      render(<Section />);

      await choose('潮見', /^PC3/);

      expect(slotSelect('潮見')).toHaveTextContent('PC3');
      expect(savePlayerSlotsAction).toHaveBeenCalledExactlyOnceWith(
        'session-1',
        {
          base: saved({ 雨宮: 2, kuro: 1 }),
          slots: saved({ 雨宮: 2, kuro: 1, 潮見: 3 }),
        },
        false,
      );
      await finishSave();
    },
  );

  it(
    '「自動」を選ぶと、応答を待たずにその人の番号を外して保存する',
    {
      meta: { criteria: ['sessions.pc-numbers.assign.clear#shown-at-once'] },
    },
    async () => {
      const finishSave = holdSave();
      render(<Section />);

      await choose('雨宮', /自動/);

      expect(slotSelect('雨宮')).toHaveTextContent('自動');
      expect(savePlayerSlotsAction).toHaveBeenCalledExactlyOnceWith(
        'session-1',
        { base: saved({ 雨宮: 2, kuro: 1 }), slots: saved({ kuro: 1 }) },
        false,
      );
      await finishSave();
    },
  );

  it(
    '続けて選ぶと、前の保存を待ち、その結果を元の番号として送る',
    {
      meta: { commonEvidence: ['session-player-slots-serial-save'] },
    },
    async () => {
      const finishFirst = holdSave();
      render(<Section />);

      await choose('潮見', /^PC3/);
      await choose('雨宮', /^PC4/);
      expect(slotSelect('雨宮')).toHaveTextContent('PC4');
      expect(savePlayerSlotsAction).toHaveBeenCalledOnce();

      await finishFirst();
      await waitFor(() =>
        expect(savePlayerSlotsAction).toHaveBeenCalledTimes(2),
      );
      expect(savePlayerSlotsAction).toHaveBeenLastCalledWith(
        'session-1',
        {
          base: saved({ 雨宮: 2, kuro: 1, 潮見: 3 }),
          slots: saved({ 雨宮: 4, kuro: 1, 潮見: 3 }),
        },
        false,
      );
    },
  );
});

describe('PC 番号の重なり', () => {
  it(
    'ほかの人と同じ番号を選ぶと、両方の欄がエラーになり、相手の名前を出して保存しない',
    {
      meta: {
        criteria: [
          'sessions.pc-numbers.assign.overlap',
          'sessions.pc-numbers.a11y.select-name',
        ],
      },
    },
    async () => {
      render(<Section />);
      expect(slotSelect('雨宮')).not.toHaveAttribute('aria-invalid', 'true');

      await choose('雨宮', /^PC1/);

      const errors = [
        ['雨宮', 'PC1がkuroさんと重なっています'],
        ['kuro', 'PC1が雨宮さんと重なっています'],
      ] as const;
      for (const [name, message] of errors) {
        expect(card(name).getByRole('alert')).toHaveTextContent(message);
        expect(slotSelect(name)).toHaveAttribute('aria-invalid', 'true');
        expect(slotSelect(name)).toHaveAccessibleDescription(
          expect.stringContaining(message),
        );
      }
      expect(card('潮見').queryByRole('alert')).not.toBeInTheDocument();
      expect(savePlayerSlotsAction).not.toHaveBeenCalled();
    },
  );

  it(
    '選び直して重なりを解消すると、エラーが消え、重なっていた間の選択もまとめて保存する',
    { meta: { criteria: ['sessions.pc-numbers.assign.overlap-resolved'] } },
    async () => {
      render(<Section />);

      await choose('雨宮', /^PC1/);
      await choose('kuro', /^PC2/);

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(savePlayerSlotsAction).toHaveBeenCalledExactlyOnceWith(
        'session-1',
        {
          base: saved({ 雨宮: 2, kuro: 1 }),
          slots: saved({ 雨宮: 1, kuro: 2 }),
        },
        false,
      );
    },
  );

  it('重なっていた相手が参加をやめると、保存していない選択を捨てる', async () => {
    const { rerender } = render(<Section />);
    await choose('雨宮', /^PC1/);

    rerender(<Section participants={[gm, amemiya, shiomi]} />);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(slotSelect('雨宮')).toHaveTextContent('PC2');
  });
});

describe('PC 番号を保存できないとき', () => {
  it(
    '最後に保存した番号に戻し、失敗を知らせて、もう一度選べる',
    {
      meta: {
        criteria: ['sessions.pc-numbers.error.save-failed'],
        commonEvidence: ['session-player-slots-save-failed'],
      },
    },
    async () => {
      render(<Section />);
      vi.mocked(savePlayerSlotsAction).mockResolvedValueOnce(
        err({ message: PLAYER_SLOTS_FAILED_MESSAGE }),
      );
      await choose('潮見', /^PC3/);
      expect(
        await screen.findByText(PLAYER_SLOTS_FAILED_MESSAGE),
      ).toBeVisible();
      await waitFor(() => expect(slotSelect('潮見')).toHaveTextContent('自動'));

      const finishSave = holdSave();
      await choose('潮見', /^PC3/);
      expect(slotSelect('潮見')).toHaveTextContent('PC3');
      expect(
        screen.queryByText(PLAYER_SLOTS_FAILED_MESSAGE),
      ).not.toBeInTheDocument();
      await finishSave();
    },
  );

  it(
    '利用者を確認できないと、ログインが切れたときはログインの案内を、ほかはその理由を出す',
    { meta: { commonEvidence: ['session-player-slots-screen-viewer'] } },
    async () => {
      for (const { reason, shown } of [
        {
          reason: 'unauthenticated',
          shown: /^ログインが切れたため、PC番号を保存できませんでした/,
        },
        {
          reason: 'unregistered',
          shown: 'PC番号を保存できませんでした。確認の結果',
        },
        {
          reason: 'unavailable',
          shown: 'PC番号を保存できませんでした。確認の結果',
        },
      ] as const) {
        vi.mocked(savePlayerSlotsAction).mockResolvedValueOnce(
          err({ reason, message: '確認の結果' }),
        );
        render(<Section />);
        await choose('潮見', /^PC3/);
        expect(await screen.findByText(shown)).toBeInTheDocument();
        expect(screen.queryByRole('dialog') === null).toBe(
          reason !== 'unauthenticated',
        );
        cleanup();
      }
    },
  );

  it(
    '応答を受け取れないと、最後に保存した番号に戻し、結果が分からないことを伝える',
    {
      meta: {
        criteria: ['sessions.pc-numbers.error.no-answer'],
        commonEvidence: ['session-player-slots-unknown'],
      },
    },
    async () => {
      vi.mocked(savePlayerSlotsAction).mockRejectedValue(
        new Error('fetch failed'),
      );
      render(<Section />);
      await choose('潮見', /^PC3/);
      expect(
        await screen.findByText(
          'サーバーに接続できず、PC番号を保存できたか確認できませんでした',
        ),
      ).toBeVisible();
      expect(document.body).not.toHaveTextContent('fetch failed');
      await waitFor(() => expect(slotSelect('潮見')).toHaveTextContent('自動'));
    },
  );

  it(
    '応答が途切れても、送り直しで成功の応答が届けば、選んだ番号のまま失敗を知らせない',
    { meta: { criteria: ['sessions.pc-numbers.error.answer-lost'] } },
    async () => {
      const resent = Promise.withResolvers<void>();
      vi.mocked(savePlayerSlotsAction)
        .mockRejectedValueOnce(new Error('fetch failed'))
        .mockImplementationOnce(async () => {
          await resent.promise;
          return ok(undefined);
        });
      render(<Section />);
      await choose('潮見', /^PC3/);
      await waitFor(() =>
        expect(savePlayerSlotsAction).toHaveBeenCalledTimes(2),
      );
      expect(slotSelect('潮見')).toHaveTextContent('PC3');
      const [first = [], second = []]: unknown[][] = vi.mocked(
        savePlayerSlotsAction,
      ).mock.calls;
      expect(second).toEqual([...first.slice(0, -1), true]);
      await act(async () => resent.resolve());
      expect(screen.queryByText(/ませんでした/)).toBeNull();
    },
  );

  it(
    '別の進行役が先に変えていると、届いた番号を表示し、先に変えられたことを知らせる',
    { meta: { criteria: ['sessions.pc-numbers.error.conflict'] } },
    async () => {
      const latest = [gm, amemiya, { ...kuro, playerSlot: 4 }, shiomi];
      const { rerender } = render(<Section />);
      vi.mocked(savePlayerSlotsAction).mockImplementationOnce(async () => {
        rerender(<Section participants={latest} />);
        return err({ message: PLAYER_SLOTS_CONFLICT_MESSAGE });
      });

      await choose('潮見', /^PC3/);

      expect(
        await screen.findByText(PLAYER_SLOTS_CONFLICT_MESSAGE),
      ).toBeVisible();
      await waitFor(() => {
        expect(slotSelect('潮見')).toHaveTextContent('自動');
        expect(slotSelect('kuro')).toHaveTextContent('PC4');
      });
    },
  );
});
