import { screen } from '@testing-library/react';
import { expect, vi } from 'vitest';

import { CREATOR_ID, player, region } from '@/__tests__/helpers/sessionDetail';
import { mockSession } from '@/app/(main)/sessions/[id]/__mocks__/detailMocks';
import {
  addParticipantAction,
  applyToSessionAction,
  cancelSessionAction,
  completeSessionAction,
  removeParticipantAction,
  rescheduleSessionAction,
  updateBasicInfoAction,
  updateCharacterSheetAction,
  updateMemoAction,
  upsertLinkAction,
  withdrawFromSessionAction,
} from '@/app/(main)/sessions/[id]/actions';
import {
  getInviteCandidatesAction,
  inviteToSessionAction,
} from '@/app/(main)/sessions/[id]/invite/actions';
import { searchUsersAction } from '@/app/(main)/sessions/memberSearch/actions';
import { ok } from '@/types/result';

import type userEvent from '@testing-library/user-event';
import type { SessionDetail } from '@/app/(main)/sessions/interface';

type User = ReturnType<typeof userEvent.setup>;

export const OUTSIDER_ID = 'id-無関係の人';
export const link = {
  linkId: 'link-a',
  sessionId: mockSession.gameSessionId,
  linkType: 'CCFOLIA',
  url: 'https://ccfolia.com/rooms/a',
  label: '本番の部屋',
  createdAt: '2026-02-01T10:00:00Z',
  updatedAt: '2026-02-01T10:00:00Z',
} as const;
/** 開始時刻を過ぎた日程 */
const startedBlock = {
  gameScheduleTimeBlockId: '01JNPAYED00000000000000001',
  sessionId: mockSession.gameSessionId,
  startAt: '2026-03-07T11:00:00Z',
  endAt: '2026-03-07T14:00:00Z',
  blockOrder: 1,
  createdBy: CREATOR_ID,
  createdAt: '2026-03-01T00:00:00Z',
  updatedAt: '2026-03-01T00:00:00Z',
};

export const button = (name: string) => screen.getByRole('button', { name });
export const field = (name: string | RegExp) =>
  screen.getByRole('textbox', { name });
export const rewrite = async (
  user: User,
  name: string | RegExp,
  text: string,
) => {
  await user.clear(field(name));
  await user.type(field(name), text);
};

export type DetailFormName =
  | '基本情報'
  | 'GMメモ'
  | 'リンクの追加'
  | 'リンクの編集'
  | 'キャラシの URL'
  | '参加申請'
  | '辞退'
  | '参加者の追加'
  | '招待'
  | '参加者を外す'
  | '日程の再調整'
  | 'セッションの取り消し'
  | 'セッションの完了';

export type DetailForm = {
  form: DetailFormName;
  viewerId: string;
  session?: Partial<SessionDetail>;
  action: (...args: never[]) => Promise<unknown>;
  /** フォームを開いて入力する */
  fill: (user: User) => Promise<void>;
  /** 送信の前に毎回する確認 */
  confirm?: (user: User) => Promise<void>;
  submit: string;
  /** 案内に添える、できなかったこと */
  summary: string;
  expectInput: () => void;
};

/** セッション詳細の、入力して送るフォーム。呼び出すテストで actions をモックしておく */
export const detailForms: DetailForm[] = [
  {
    form: '基本情報',
    viewerId: CREATOR_ID,
    action: updateBasicInfoAction,
    fill: async (user) => {
      await user.click(button('基本情報を編集'));
      await rewrite(user, /セッション名/, '雪の館');
      await user.click(screen.getByRole('radio', { name: 'フォロワーのみ' }));
      await user.click(button('シナリオを解除'));
    },
    submit: '保存',
    summary: '基本情報を保存できませんでした',
    expectInput: () => {
      expect(field(/セッション名/)).toHaveValue('雪の館');
      expect(
        screen.getByRole('radio', { name: 'フォロワーのみ' }),
      ).toBeChecked();
      expect(region('基本情報').getByText('シナリオ未設定')).toBeVisible();
    },
  },
  {
    form: 'GMメモ',
    viewerId: CREATOR_ID,
    action: updateMemoAction,
    fill: async (user) => {
      await user.click(button('GMメモを編集'));
      await rewrite(user, 'GMメモ', '犯人は執事');
    },
    submit: '保存',
    summary: 'GMメモを保存できませんでした',
    expectInput: () => expect(field('GMメモ')).toHaveValue('犯人は執事'),
  },
  {
    form: 'リンクの追加',
    viewerId: CREATOR_ID,
    session: { links: [link] },
    action: upsertLinkAction,
    fill: async (user) => {
      await user.click(button('リンクを追加'));
      await screen.findByRole('dialog', { name: 'リンクを追加' });
      await rewrite(user, /URL/, 'https://example.com/new');
      await rewrite(user, /ラベル/, '控室');
    },
    submit: '追加',
    summary: 'リンクを保存できませんでした',
    expectInput: () => {
      expect(field(/URL/)).toHaveValue('https://example.com/new');
      expect(field(/ラベル/)).toHaveValue('控室');
    },
  },
  {
    form: 'リンクの編集',
    viewerId: CREATOR_ID,
    session: { links: [link] },
    action: upsertLinkAction,
    fill: async (user) => {
      await user.click(button('本番の部屋を編集'));
      await screen.findByRole('dialog', { name: 'リンクを編集' });
      await rewrite(user, /ラベル/, '前半の部屋');
    },
    submit: '更新',
    summary: 'リンクを保存できませんでした',
    expectInput: () => {
      expect(field(/URL/)).toHaveValue(link.url);
      expect(field(/ラベル/)).toHaveValue('前半の部屋');
    },
  },
  {
    form: 'キャラシの URL',
    viewerId: player.userId,
    action: updateCharacterSheetAction,
    fill: async (user) => {
      await user.click(button('キャラクターシートURLを編集'));
      await rewrite(
        user,
        'キャラクターシートURL',
        'https://example.com/sheet/new',
      );
    },
    submit: '保存',
    summary: 'キャラシを保存できませんでした',
    expectInput: () =>
      expect(field('キャラクターシートURL')).toHaveValue(
        'https://example.com/sheet/new',
      ),
  },
  {
    form: '参加申請',
    viewerId: OUTSIDER_ID,
    session: { sessionPhase: 'RECRUITING' },
    action: applyToSessionAction,
    fill: async (user) => {
      await user.click(button('参加申請'));
      await screen.findByRole('dialog', { name: 'セッションに参加申請' });
      await user.click(screen.getByRole('radio', { name: /^観戦/ }));
      await user.type(field('一言メッセージ'), 'よろしくお願いします');
    },
    submit: '申請を送る',
    summary: '参加を申請できませんでした',
    expectInput: () => {
      expect(screen.getByRole('radio', { name: /^観戦/ })).toBeChecked();
      expect(field('一言メッセージ')).toHaveValue('よろしくお願いします');
    },
  },
  {
    form: '辞退',
    viewerId: player.userId,
    action: withdrawFromSessionAction,
    fill: async (user) => {
      await user.click(button('辞退する'));
      await screen.findByRole('dialog', {
        name: 'セッションから辞退しますか？',
      });
      await user.type(field('辞退の理由'), '体調が悪いため');
    },
    submit: '辞退する',
    summary: '辞退できませんでした',
    expectInput: () =>
      expect(field('辞退の理由')).toHaveValue('体調が悪いため'),
  },
  {
    form: '参加者の追加',
    viewerId: CREATOR_ID,
    action: addParticipantAction,
    fill: async (user) => {
      await user.click(button('参加者を追加'));
      await screen.findByRole('dialog', { name: '参加者を追加' });
      vi.mocked(searchUsersAction).mockResolvedValue(
        ok([
          {
            user_id: '01HNEWC0MER000000000000001',
            user_name: 'daiyaku',
            nickname: '代役の人',
            image: null,
          },
        ]),
      );
      await user.type(field('利用者を探す'), '代役');
      await user.click(await screen.findByRole('radio', { name: /代役の人/ }));
      await user.click(screen.getByRole('radio', { name: '観戦者' }));
    },
    submit: '参加を確定',
    summary: '参加者を追加できませんでした',
    expectInput: () => {
      expect(screen.getByRole('radio', { name: /代役の人/ })).toBeChecked();
      expect(screen.getByRole('radio', { name: '観戦者' })).toBeChecked();
    },
  },
  {
    form: '招待',
    viewerId: CREATOR_ID,
    session: { visibility: 'LINK_ONLY' },
    action: inviteToSessionAction,
    fill: async (user) => {
      vi.mocked(getInviteCandidatesAction).mockResolvedValue(
        ok({
          following: [
            {
              user_id: '01HNEWC0MER000000000000001',
              user_name: 'daiyaku',
              nickname: '代役の人',
              image: null,
            },
          ],
          invitedUserIds: [],
        }),
      );
      await user.click(button('招待を送る'));
      await user.click(
        await screen.findByRole('checkbox', { name: /代役の人/ }),
      );
    },
    submit: '1人に送る',
    summary: '招待を送れませんでした',
    expectInput: () => {
      expect(screen.getByRole('checkbox', { name: /代役の人/ })).toBeChecked();
      expect(button('1人に送る')).toBeVisible();
    },
  },
  {
    form: '参加者を外す',
    viewerId: CREATOR_ID,
    action: removeParticipantAction,
    fill: async (user) => {
      await user.click(button('プレイヤーの人の操作'));
      await user.click(
        await screen.findByRole('menuitem', { name: '参加者から外す' }),
      );
      await screen.findByRole('dialog', {
        name: 'プレイヤーの人さんを参加者から外す',
      });
      await user.type(
        field('プレイヤーの人さんへのメッセージ'),
        '連絡が取れなかったため',
      );
    },
    submit: '外す',
    summary: '参加者を外せませんでした',
    expectInput: () =>
      expect(field('プレイヤーの人さんへのメッセージ')).toHaveValue(
        '連絡が取れなかったため',
      ),
  },
  {
    form: '日程の再調整',
    viewerId: CREATOR_ID,
    session: {
      sessionPhase: 'IN_PROGRESS',
      schedulePhase: 'CONFIRMED',
      scheduleTimeBlocks: [startedBlock],
    },
    action: rescheduleSessionAction,
    fill: async (user) => {
      await user.click(button('セッションの操作'));
      await user.click(
        await screen.findByRole('menuitem', { name: '日程を再調整する' }),
      );
      await screen.findByRole('dialog', { name: '日程の再調整' });
      await user.click(screen.getByRole('checkbox', { name: /^3月7日/ }));
      await user.type(field('参加者へのメッセージ'), '人数が揃わなかったため');
    },
    submit: '再調整を始める',
    summary: '日程の再調整を始められませんでした',
    expectInput: () => {
      expect(screen.getByRole('checkbox', { name: /^3月7日/ })).toBeChecked();
      expect(field('参加者へのメッセージ')).toHaveValue(
        '人数が揃わなかったため',
      );
    },
  },
  {
    form: 'セッションの取り消し',
    viewerId: CREATOR_ID,
    session: { sessionPhase: 'RECRUITING' },
    action: cancelSessionAction,
    fill: async (user) => {
      await user.click(button('セッションの操作'));
      await user.click(
        await screen.findByRole('menuitem', { name: 'セッションを取り消す' }),
      );
      await screen.findByRole('alertdialog');
      await user.type(field(/取り消し理由/), '急用のため');
    },
    confirm: async (user) => {
      await user.type(field(/「取り消す」と入力/), '取り消す');
    },
    submit: 'セッションを取り消す',
    summary: 'セッションを取り消せませんでした',
    expectInput: () => expect(field(/取り消し理由/)).toHaveValue('急用のため'),
  },
  {
    form: 'セッションの完了',
    viewerId: CREATOR_ID,
    session: { sessionPhase: 'IN_PROGRESS' },
    action: completeSessionAction,
    fill: async (user) => {
      await user.click(button('セッションを完了にする'));
      await screen.findByRole('dialog', {
        name: 'セッションを完了にする',
      });
      await user.type(field('結果'), '全員生還');
      await user.type(field('振り返り'), '次は続編');
    },
    submit: '完了する',
    summary: 'セッションを完了にできませんでした',
    expectInput: () => {
      expect(field('結果')).toHaveValue('全員生還');
      expect(field('振り返り')).toHaveValue('次は続編');
    },
  },
];
