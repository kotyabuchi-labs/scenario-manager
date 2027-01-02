// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  approveApplicationAction,
  rejectApplicationAction,
} from '../../actions';
import { ApplicationApprovalContent } from '../ApplicationApprovalContent';

import { err, ok } from '@/types/result';

import type { Route } from 'next';
import type { UrlUpdateEvent } from 'nuqs/adapters/testing';
import type {
  ApplicationSessionSummary,
  ApplicationWithUser,
} from '../../interface';

vi.mock('../../actions', () => ({
  approveApplicationAction: vi.fn(),
  rejectApplicationAction: vi.fn(),
}));

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(function ResizeObserver() {
      return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

const SESSION_ID = '01HSESSION0000000000000001';
const summary: ApplicationSessionSummary = {
  sessionName: '深淵の呼び声',
  sessionPhase: 'RECRUITING',
  scheduleDate: '2026-12-13',
  maxParticipantCount: 4,
  remainingSeatCount: 2,
  keeper: null,
  scheduleTimeBlocks: [
    { startAt: '2026-12-13T05:00:00Z', endAt: '2026-12-13T09:00:00Z' },
  ],
};

const createApplication = (
  userName: string,
  nickname: string,
  appliedAt: string,
  participantStatus: ApplicationWithUser['participantStatus'] = 'PENDING',
  participantType: ApplicationWithUser['participantType'] = 'PLAYER',
): ApplicationWithUser => ({
  sessionId: SESSION_ID,
  userId: userName,
  participantType,
  participantStatus,
  appliedAt,
  applicationMessage: null,
  approvedAt: null,
  user: { userId: userName, userName, nickname, image: null, bio: null },
});

const pendingAlice = createApplication(
  'alice',
  'アリス',
  '2026-11-25T10:00:00Z',
);
const applications = [
  pendingAlice,
  createApplication('bob', 'ボブ', '2026-11-28T10:00:00Z'),
  createApplication(
    'charlie',
    'チャーリー',
    '2026-11-27T10:00:00Z',
    'CONFIRMED',
    'SPECTATOR',
  ),
];

const setup = (
  searchParams = '',
  items = applications,
  sessionSummary = summary,
) => {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  // hasMemory を付けない。テスト用アダプターは URL を待たずに書き込むため、1文字目の URL が
  // 2文字目の入力のあとに届くと nuqs が state をその古い値に戻し、検索欄の文字が欠ける。
  // 画面の状態は nuqs のフックが持つので、URL への反映は onUrlUpdate で確かめる。
  render(
    <NuqsTestingAdapter searchParams={searchParams} onUrlUpdate={onUrlUpdate}>
      <ApplicationApprovalContent
        sessionId={SESSION_ID}
        summary={sessionSummary}
        applications={items}
        backHref={`/sessions/${SESSION_ID}` as Route}
      />
    </NuqsTestingAdapter>,
  );
  return { user: userEvent.setup(), onUrlUpdate };
};

const getSeatMeter = () =>
  screen.getByRole('meter', { name: 'プレイヤーの席' });

const getApplicationList = () =>
  within(screen.getByRole('region', { name: '参加申請' }));

it('参加していた人が退会したあとも一覧を表示し、「退会した利用者」の名前をリンクにせず、検索と名前順でも扱える', () => {
  const withdrawn = {
    ...createApplication('dave', '', '2026-11-26T10:00:00Z', 'CONFIRMED'),
    user: null,
  };
  setup('?status=all&sort=name&q=退会', [...applications, withdrawn], {
    ...summary,
    sessionPhase: 'COMPLETED',
  });

  const card = screen.getByRole('article', {
    name: '退会した利用者の申請',
  });
  expect(within(card).getByText('退会した利用者')).toBeVisible();
  expect(within(card).queryByRole('link')).toBeNull();
  expect(screen.getAllByRole('article')).toHaveLength(1);
});

describe('ApplicationApprovalContent', () => {
  it('初期表示は承認待ちの申請だけを新しい順に並べ、件数を表示する', () => {
    setup();

    expect(
      screen.getByRole('radio', { name: /^承認待ち\s*2件$/ }),
    ).toBeChecked();
    expect(
      screen.getByRole('heading', { level: 1, name: '参加申請' }),
    ).toBeVisible();
    expect(getApplicationList().getByText('2件')).toBeVisible();
    const list = screen.getAllByRole('listitem');
    expect(list).toHaveLength(2);
    expect(list[0]).toHaveTextContent('ボブ');
    expect(list[1]).toHaveTextContent('アリス');
    expect(screen.queryByText('チャーリー')).not.toBeInTheDocument();
  });

  it('「すべて」を選ぶと承認済みの申請も表示し、URL に反映する', async () => {
    const { user, onUrlUpdate } = setup();
    await user.click(screen.getByRole('radio', { name: /^すべて\s*3件$/ }));

    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('チャーリー')).toBeVisible();
    expect(getApplicationList().getByText('3件')).toBeVisible();
    await waitFor(() => {
      expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('status')).toBe(
        'all',
      );
    });
  });

  it.each([
    'リス',
    'ALI',
  ])('「%s」で申請者名を部分一致検索できる', async (query) => {
    const { user } = setup();
    const searchbox = screen.getByRole('searchbox', { name: '申請者名で検索' });
    await user.type(searchbox, query);

    expect(searchbox).toHaveValue(query);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('アリス')).toBeVisible();
    expect(screen.queryByText('ボブ')).not.toBeInTheDocument();
    expect(getApplicationList().getByText('1件')).toBeVisible();
  });

  it('「名前順」を選ぶと申請者名で並び替える', async () => {
    const { user } = setup();
    const sort = screen.getByRole('radiogroup', { name: '並び替え' });
    await user.click(within(sort).getByRole('radio', { name: '名前順' }));

    const list = screen.getAllByRole('listitem');
    expect(list[0]).toHaveTextContent('アリス');
    expect(list[1]).toHaveTextContent('ボブ');
  });

  it('残席との差から使用席数を表示し、承認済みの観戦者を数える', () => {
    setup();

    expect(getSeatMeter()).toHaveAttribute('aria-valuenow', '2');
    expect(getSeatMeter()).toHaveAttribute('aria-valuemax', '4');
    expect(screen.getByText('観戦者 1人')).toBeVisible();
    expect(screen.getByText('12月13日（日）14:00〜18:00')).toBeVisible();
  });

  it('承認の応答まで件数と使用席数の更新を維持し、失敗すると元に戻す', async () => {
    const response =
      Promise.withResolvers<
        Awaited<ReturnType<typeof approveApplicationAction>>
      >();
    vi.mocked(approveApplicationAction).mockReturnValueOnce(response.promise);
    const { user } = setup('', [pendingAlice]);

    await user.click(
      screen.getByRole('button', { name: 'アリスの申請を承認する' }),
    );

    expect(approveApplicationAction).toHaveBeenCalledWith(
      SESSION_ID,
      pendingAlice.userId,
      pendingAlice.participantType,
      false,
    );
    expect(getSeatMeter()).toHaveAttribute('aria-valuenow', '3');
    expect(getApplicationList().getByText('0件')).toBeVisible();

    await user.type(
      screen.getByRole('searchbox', { name: '申請者名で検索' }),
      'アリス',
    );

    expect(getSeatMeter()).toHaveAttribute('aria-valuenow', '3');
    expect(getApplicationList().getByText('0件')).toBeVisible();
    expect(
      screen.getByRole('radio', { name: /^承認待ち\s*0件$/ }),
    ).toBeChecked();
    expect(
      screen.getByRole('radio', { name: /^承認済み\s*1件$/ }),
    ).toBeVisible();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();

    await act(async () => {
      response.resolve(err({ message: '承認できませんでした' }));
    });

    expect(screen.getByText('承認できませんでした')).toBeVisible();
    expect(getSeatMeter()).toHaveAttribute('aria-valuenow', '2');
    expect(getApplicationList().getByText('1件')).toBeVisible();
    expect(
      screen.getByRole('radio', { name: /^承認待ち\s*1件$/ }),
    ).toBeChecked();
    expect(
      screen.getByRole('radio', { name: /^承認済み\s*0件$/ }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'アリスの申請を承認する' }),
    ).toBeEnabled();
  });

  it('選んだ状態に申請がない場合は、その状態の空状態を表示する', () => {
    setup('?status=pending', []);

    expect(screen.getByText('承認待ちの申請はありません')).toBeVisible();
  });

  it('承認済みの申請がない場合は、承認済みの空状態を表示する', () => {
    setup('?status=confirmed', [pendingAlice]);

    expect(screen.getByText('承認済みの申請はありません')).toBeVisible();
  });

  it('検索に一致する申請がない場合は、検索を取り消すボタンを出す', async () => {
    const { user } = setup('?q=xyz');

    expect(
      screen.getByText('検索条件に一致する申請はありません'),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: '検索をクリア' }));
    expect(
      screen.queryByText('検索条件に一致する申請はありません'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('searchbox', { name: '申請者名で検索' }),
    ).toHaveValue('');
  });
  it('拒否は確認ダイアログで確かめてから実行し、応答を待つ間は一覧と件数から外す', async () => {
    const response =
      Promise.withResolvers<
        Awaited<ReturnType<typeof rejectApplicationAction>>
      >();
    vi.mocked(rejectApplicationAction).mockReturnValueOnce(response.promise);
    const { user } = setup('', [pendingAlice]);

    await user.click(
      screen.getByRole('button', { name: 'アリスの申請を拒否する' }),
    );
    const dialog = await screen.findByRole('alertdialog', {
      name: 'アリスさんの申請を拒否しますか？',
    });
    expect(rejectApplicationAction).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: '拒否する' }));

    expect(rejectApplicationAction).toHaveBeenCalledWith(
      SESSION_ID,
      pendingAlice.userId,
      false,
    );
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(
      screen.getByRole('radio', { name: /^承認待ち\s*0件$/ }),
    ).toBeChecked();
    expect(screen.getByRole('radio', { name: /^すべて\s*0件$/ })).toBeVisible();

    // 成功すると、サーバーから届く新しい一覧（revalidatePath）を待たずにお知らせを出す
    await act(async () => {
      response.resolve(ok(undefined));
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'アリスさんの申請を拒否しました',
    );
  });

  it('確認ダイアログで「キャンセル」を選ぶと拒否しない', async () => {
    const { user } = setup('', [pendingAlice]);

    await user.click(
      screen.getByRole('button', { name: 'アリスの申請を拒否する' }),
    );
    const dialog = await screen.findByRole('alertdialog');
    await user.click(
      within(dialog).getByRole('button', { name: 'キャンセル' }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(rejectApplicationAction).not.toHaveBeenCalled();
    expect(screen.getByText('アリス')).toBeVisible();
  });

  it('承認に成功するとお知らせを出す', async () => {
    vi.mocked(approveApplicationAction).mockResolvedValueOnce(ok(undefined));
    const { user } = setup('', [pendingAlice]);

    await user.click(
      screen.getByRole('button', { name: 'アリスの申請を承認する' }),
    );

    expect(await screen.findByRole('status')).toHaveTextContent(
      'アリスさんの申請を承認しました',
    );
    // 押したボタンは一覧から消えるため、一覧の見出しへフォーカスを移す
    expect(
      screen.getByRole('heading', { level: 1, name: '参加申請' }),
    ).toHaveFocus();
  });

  it('プレイヤーの席が埋まっているとプレイヤーの承認を止め、理由を示す', async () => {
    const spectator = createApplication(
      'dave',
      'デイブ',
      '2026-11-26T10:00:00Z',
      'PENDING',
      'SPECTATOR',
    );
    const { user } = setup('', [pendingAlice, spectator], {
      ...summary,
      remainingSeatCount: 0,
    });

    const approveAlice = screen.getByRole('button', {
      name: 'アリスの申請を承認する',
    });
    expect(approveAlice).toHaveAttribute('aria-disabled', 'true');
    expect(approveAlice).toHaveAccessibleDescription(
      'プレイヤーの席が埋まっています',
    );
    await user.click(approveAlice);
    expect(approveApplicationAction).not.toHaveBeenCalled();

    expect(
      screen.getByRole('button', { name: 'デイブの申請を承認する' }),
    ).not.toHaveAttribute('aria-disabled');
  });
});
