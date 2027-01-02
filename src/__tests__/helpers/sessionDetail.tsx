import { Fragment } from 'react';
import { act, cleanup, screen, within } from '@testing-library/react';
import { isNil } from 'ramda';
import { onTestFinished, vi } from 'vitest';

import { renderRoute } from './renderRoute';

import { getAllSystems } from '@/app/(main)/scenarios/adapter';
import { mockSession } from '@/app/(main)/sessions/[id]/__mocks__/detailMocks';
import { SessionDetailRoute } from '@/app/(main)/sessions/[id]/_components/SessionDetailRoute';
import { getSessionDetail } from '@/app/(main)/sessions/[id]/adapter';
import { hasUserAvailabilitySubmission } from '@/app/(main)/sessions/[id]/schedule/availability/adapter';
import SessionsErrorPage from '@/app/(main)/sessions/error';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { getPageViewerId } from '@/lib/pageViewerId';
import { ok, type Result } from '@/types/result';

import type { ComponentType, PropsWithChildren } from 'react';
import type {
  ParticipantWithUser,
  SessionDetail,
} from '@/app/(main)/sessions/interface';

/** サーバーが決めた日本時間の今日 */
export const TODAY = '2026-03-17';

/** セッションの参加者。名前は表示名（ニックネーム）と同じにする。 */
export const createMember = (
  nickname: string,
  overrides: Partial<ParticipantWithUser> = {},
) =>
  ({
    sessionId: mockSession.gameSessionId,
    userId: `id-${nickname}`,
    participantType: 'PLAYER',
    participantStatus: 'CONFIRMED',
    appliedAt: '2026-02-02T12:00:00Z',
    approvedAt: '2026-02-02T14:00:00Z',
    characterSheetUrl: null,
    hasCharacterSheet: false,
    playerSlot: null,
    createdAt: '2026-02-02T12:00:00Z',
    updatedAt: '2026-02-02T14:00:00Z',
    ...overrides,
    user: {
      userId: `id-${nickname}`,
      userName: `user-${nickname}`,
      nickname,
      image: null,
    },
  }) satisfies ParticipantWithUser;

/** 確定した参加者（GM・キャラシを登録したプレイヤー）と、申請中の利用者 */
export const gm = createMember('GMの人', { participantType: 'KEEPER' });
export const player = createMember('プレイヤーの人', {
  characterSheetUrl: 'https://example.com/sheet/player',
  hasCharacterSheet: true,
});
export const applicant = createMember('申請中の人', {
  participantStatus: 'PENDING',
  appliedAt: '2026-02-03T09:00:00Z',
  approvedAt: null,
});

/** 作成者は参加者ではない。GM・プレイヤー・申請中の人が1人ずついる募集中のセッション */
export const CREATOR_ID = mockSession.creator.userId;
export const createDetail = (
  overrides: Partial<SessionDetail> = {},
): SessionDetail => ({
  ...mockSession,
  keeperId: gm.userId,
  keeper: { userId: gm.userId, userName: gm.user.userName },
  managerIds: [gm.userId, CREATOR_ID],
  participants: [player, applicant, gm],
  ...overrides,
});

/** 主催者（作成者と GM）と、主催者でない利用者（確定・申請中・無関係・未ログイン） */
export const MANAGERS = [CREATOR_ID, gm.userId];
export const NON_MANAGERS = [
  player.userId,
  applicant.userId,
  'id-無関係の人',
  null,
];

type OpenSessionDetailOptions = {
  session?: SessionDetail;
  /** 取得が失敗したときなど、取得の結果をそのまま渡す */
  result?: Result<SessionDetail>;
  /** 画面を開いた利用者の ID。未ログインは null */
  viewerId?: string | null;
  /** 開いた利用者がスケジュールを提出済みか */
  hasSubmitted?: boolean;
  /** ログインの案内など、アプリの外枠が置く部品で画面を包む */
  Wrapper?: ComponentType<PropsWithChildren>;
};

/**
 * セッション詳細を、DB からの取得だけを差し替えて開く。もう一度呼ぶと開き直す。
 * 呼び出すテストで、取得の関数（adapter・pageViewerId）と actions をモックしておく。
 */
export const openSessionDetail = async ({
  session = createDetail(),
  result = ok(session),
  viewerId = null,
  hasSubmitted = false,
  Wrapper = Fragment,
}: OpenSessionDetailOptions = {}) => {
  cleanup();
  vi.mocked(getSessionDetail).mockResolvedValue(result);
  vi.mocked(getAllSystems).mockResolvedValue(ok([]));
  vi.mocked(getPageViewerId).mockResolvedValue(viewerId);
  vi.mocked(hasUserAvailabilitySubmission).mockResolvedValue(ok(hasSubmitted));
  const load = async () => (
    <JotaiProvider>
      <Wrapper>
        {await SessionDetailRoute({ id: session.gameSessionId })}
      </Wrapper>
      <SystemMessage />
    </JotaiProvider>
  );
  const { rerender } = await renderRoute(load, SessionsErrorPage);

  return {
    /** Server Action が保存したあとの、サーバーから届く新しい表示に替える。 */
    refresh: async (saved: Partial<SessionDetail>) => {
      vi.mocked(getSessionDetail).mockResolvedValue(
        ok({ ...session, ...saved }),
      );
      const page = await load();
      act(() => rerender(page));
    },
  };
};

/** 主催者（作成者）として開く。 */
export const openAsManager = (overrides: Partial<SessionDetail> = {}) =>
  openSessionDetail({
    viewerId: CREATOR_ID,
    session: createDetail(overrides),
  });

/** 応答を止めておき、待っている間の表示を確かめられるようにする。 */
export const holdResponse = <T,>(action: (...args: never[]) => Promise<T>) => {
  const { promise, resolve } = Promise.withResolvers<T>();
  vi.mocked(action).mockReturnValueOnce(promise);
  // 途中で落ちても、終わらない更新を次のテストへ持ち越さない（React は更新をまとめて待つため）
  onTestFinished(() => resolve(undefined as T));
  return {
    respond: (response: T) => act(async () => resolve(response)),
  };
};

/** 見出しの領域（セッション名と同じ header）。ダイアログの背景になっていても探す。 */
export const intro = () => {
  const header = screen
    .getByRole('heading', { level: 1, hidden: true })
    .closest('header');
  if (isNil(header)) throw new Error('見出しの領域がありません');
  return within(header);
};

/** 本文の欄・案内のカード（例: 参加者、開催まで） */
export const region = (name: string) =>
  within(screen.getByRole('region', { name }));

/** 欄に並ぶ「名前と値」の組 */
export const definitionList = (list: ReturnType<typeof within>) =>
  list
    .getAllByRole('term')
    .map((term: HTMLElement) => [
      term.textContent,
      term.nextElementSibling?.textContent ?? null,
    ]);

/** 見出しの下に並ぶ、開催日・時間・参加者・想定時間 */
export const statValue = (label: string) => {
  const term = screen
    .getAllByRole('term')
    .find(({ textContent }) => textContent === label);
  return term?.nextElementSibling?.textContent;
};
