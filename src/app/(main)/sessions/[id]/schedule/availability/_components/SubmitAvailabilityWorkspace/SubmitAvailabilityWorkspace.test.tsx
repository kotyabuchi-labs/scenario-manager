import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  afterEach,
  assert,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { SubmitAvailabilityPageContent } from '../SubmitAvailabilityPageContent';
import { SubmitAvailabilityWorkspace } from './SubmitAvailabilityWorkspace';

import { resolveSessionDetailReturnTo } from '@/app/(main)/sessions/routeState';
import { err, ok, type Result } from '@/types/result';

import type { ActionFailure } from '@/lib/actionFailure';
import type {
  AvailabilityTimeBlockInput,
  AvailabilityTimeBlockRow,
  AvailabilityWorkspaceData,
  ScheduleMember,
} from '../../interface';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const myId = 'player-self';
const sessionId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const submittedAt = new Date('2026-11-26T12:00+09:00').toISOString();

const makeBlock = (start: string, end: string) => ({
  startAt: new Date(`${start}+09:00`).toISOString(),
  endAt: new Date(`${end}+09:00`).toISOString(),
});
const myBlock = makeBlock('2026-12-12T13:00', '2026-12-12T16:00');
const addedBlock = makeBlock('2026-12-12T19:30', '2026-12-12T22:00');

const makeMember = (
  userId: string,
  userName: string,
  participantType: ScheduleMember['participantType'] = 'PLAYER',
  hasSubmitted = true,
): ScheduleMember => ({
  userId,
  userName,
  participantType,
  hasSubmitted,
  isHost: participantType === 'KEEPER',
  isCurrentUser: userId === myId,
  isRequired: participantType !== 'SPECTATOR',
});

const me = makeMember(myId, '自分の名前');
const host = {
  ...makeMember('keeper', '佐藤', 'KEEPER'),
  image: '/storybook/avatar-haruka.jpg',
};
const player = makeMember('player-next-day', '鈴木');
const spectator = makeMember('spectator', '山本', 'SPECTATOR');
const unsubmitted = makeMember('player-unsubmitted', '田中', 'PLAYER', false);

const makeRow = (
  block: AvailabilityTimeBlockInput,
  userId = myId,
  index = 0,
) => ({
  ...block,
  userId,
  sessionId,
  availabilityTimeBlockId: `${userId}-${index}`,
  createdAt: submittedAt,
  updatedAt: submittedAt,
});

const makeOtherRow = (
  block: AvailabilityTimeBlockInput,
  { userId, userName, participantType, isHost }: ScheduleMember,
) => ({ ...makeRow(block, userId), userName, participantType, isHost });

const workspaceData: AvailabilityWorkspaceData = {
  sessionId,
  sessionName: '月の裏側',
  minPlaytimeMinutes: 180,
  isRescheduling: false,
  currentUserId: myId,
  members: [me, host, player, spectator, unsubmitted],
  myAvailabilityTimeBlocks: [makeRow(myBlock)],
  myLastSubmittedAt: submittedAt,
  otherUserAvailabilityTimeBlocks: [
    makeOtherRow(
      { ...addedBlock, startAt: addedBlock.startAt.replace('Z', '+00:00') },
      host,
    ),
    makeOtherRow(makeBlock('2026-12-13T18:00', '2026-12-13T21:00'), player),
    makeOtherRow(makeBlock('2026-12-12T23:00', '2026-12-13T01:00'), spectator),
  ],
  withdrawnMembers: [],
  confirmedScheduleTimeBlocks: [],
};

const getBar = () => screen.getByRole('region', { name: '選択内容と操作' });
const getSidebar = () =>
  within(screen.getByRole('complementary', { name: '他の人のスケジュール' }));
const getAddButton = () =>
  screen.getByRole('button', { name: /^スケジュールを追加$/ });
const getSaveButton = () =>
  within(getBar()).getByRole('button', { name: '提出を保存' });
const getStatus = () => within(getBar()).getByRole('status');

const fillTimeBlock = (start: string, end: string) => {
  fireEvent.change(screen.getByLabelText('開始', { exact: true }), {
    target: { value: start },
  });
  fireEvent.change(screen.getByLabelText('終了', { exact: true }), {
    target: { value: end },
  });
};

const savedRows = (
  blocks: AvailabilityTimeBlockInput[],
): Result<AvailabilityTimeBlockRow[], ActionFailure> =>
  ok(blocks.map((block, index) => makeRow(block, myId, index)));

describe('SubmitAvailabilityWorkspace', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T12:00+09:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('作業面の中に見出しとセッション詳細へのリンクを表示する', () => {
    render(
      <SubmitAvailabilityPageContent
        workspaceData={workspaceData}
        cancelHref={resolveSessionDetailReturnTo(undefined, sessionId)}
      />,
    );

    const panel = within(
      screen.getByRole('region', { name: /^スケジュールの提出$/ }),
    );
    expect(panel.getByRole('heading', { level: 1 })).toHaveTextContent(
      'スケジュールの提出',
    );
    expect(
      panel.getByRole('link', { name: /^セッション詳細に戻る$/ }),
    ).toHaveAttribute('href', `/sessions/${sessionId}`);
    expect(panel.getByText(workspaceData.sessionName)).toBeVisible();
    expect(
      panel.getByRole('region', { name: 'スケジュールカレンダー' }),
    ).toBeVisible();
  });

  it('カレンダーのセルと凡例に自分と他の人のスケジュールを表示する', () => {
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
      />,
    );

    const calendar = screen.getByRole('region', {
      name: 'スケジュールカレンダー',
    });
    const heading = within(calendar).getByRole('heading', {
      name: 'スケジュールカレンダー',
      level: 2,
    });
    expect(heading.id).not.toBe('');
    expect(calendar).toHaveAttribute('aria-labelledby', heading.id);
    const day = within(calendar).getByRole('button', {
      name: '12月12日 あなたのスケジュール1件 13:00〜16:00 他2人が参加可能',
    });
    expect(day).toHaveAttribute('data-level', '0');
    expect(day).toHaveTextContent('13:00〜16:00');
    expect(day).toHaveTextContent('他2人が参加可能');
    expect(
      screen.getByRole('button', { name: /^12月13日 .*他1人が参加可能$/ }),
    ).toHaveAttribute('data-level', '1');

    const legend = screen.getByRole('list', { name: 'スケジュールの凡例' });
    expect(
      within(legend)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['自分の参加可能時間', '他1人が参加可能', '他2人以上が参加可能']);
    expect(
      screen.getByRole('heading', { name: '12月12日（土）に追加', level: 2 }),
    ).toBeVisible();
  });

  it('提出の各セクションを独立した面として表示する', () => {
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
      />,
    );

    const headings = [
      'スケジュールカレンダー',
      '12月12日（土）に追加',
      'あなたのスケジュール 1件',
      '他の人のスケジュール',
    ];
    const panels = headings.map((name) => {
      const heading = screen.getByRole('heading', { name, level: 2 });
      const panel = heading.closest('[data-browse-panel]');
      expect(panel).toHaveAttribute('data-browse-panel', 'filter');
      expect(panel?.parentElement?.closest('[data-browse-panel]')).toBeNull();
      return panel;
    });
    expect(new Set(panels).size).toBe(headings.length);
    const editor = screen.getByRole('region', { name: '12月12日（土）に追加' });
    expect(editor).toBe(panels[1]);
    expect(editor.nextElementSibling).toBe(panels[2]);

    const remove = screen.getByRole('button', {
      name: /13:00から16:00を削除$/,
    });
    expect(remove).toHaveAttribute('data-remove-time-block');
    expect(remove.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('ドロワーでも他の人のスケジュールを面として表示する', async () => {
    const user = userEvent.setup();
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
      />,
    );

    await user.click(
      within(getBar()).getByRole('button', { name: '他の人のスケジュール' }),
    );
    const drawer = await screen.findByRole('dialog', {
      name: '他の人のスケジュール',
    });
    const heading = within(drawer).getByRole('heading', {
      name: '他の人のスケジュール',
      level: 2,
    });
    expect(heading.closest('[data-browse-panel]')).toHaveAttribute(
      'data-browse-panel',
      'filter',
    );
  });

  it('他の参加者カードに主催・参加種別・画像または頭文字・提出状態を表示する', () => {
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
      />,
    );

    const sidebar = getSidebar();
    const hostCard = sidebar.getByText('佐藤', { exact: true }).closest('li');
    assert(hostCard);
    const hostItem = within(hostCard);
    expect(hostItem.getByText('主催', { exact: true })).toBeVisible();
    expect(hostItem.getByText('GM', { exact: true })).toBeVisible();
    expect(
      hostItem.getByTestId('avatar').querySelector('img'),
    ).toBeInTheDocument();
    expect(sidebar.getByText('観戦', { exact: true })).toBeVisible();
    expect(sidebar.getAllByText('PL', { exact: true })).toHaveLength(2);
    const playerCard = sidebar.getByText('田中', { exact: true }).closest('li');
    assert(playerCard);
    const playerItem = within(playerCard);
    expect(playerItem.getByTestId('avatar-fallback')).toHaveTextContent('田');
    expect(playerItem.getByText('まだ提出していません')).toBeVisible();
  });

  it('開始と終了をそれぞれ30分前後に動かし、日付をまたげる', async () => {
    const user = userEvent.setup();
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
      />,
    );

    const start = screen.getByLabelText('開始', { exact: true });
    const end = screen.getByLabelText('終了', { exact: true });
    fillTimeBlock('2026-12-12T00:00', '2026-12-12T23:30');

    await user.click(screen.getByRole('button', { name: '開始を30分早める' }));
    expect(start).toHaveValue('2026-12-11T23:30');
    expect(end).toHaveValue('2026-12-12T23:30');
    await user.click(
      screen.getByRole('button', { name: '開始を30分遅らせる' }),
    );
    expect(start).toHaveValue('2026-12-12T00:00');

    await user.click(
      screen.getByRole('button', { name: '終了を30分遅らせる' }),
    );
    expect(end).toHaveValue('2026-12-13T00:00');
    const editor = within(screen.getByRole('region', { name: /に追加$/ }));
    expect(editor.getByRole('status')).toHaveTextContent('長さ 24時間');
    expect(start).toHaveValue('2026-12-12T00:00');
    await user.click(screen.getByRole('button', { name: '終了を30分早める' }));
    expect(end).toHaveValue('2026-12-12T23:30');
  });

  it('30分動かして開始と終了が同時刻になった場合は追加できない', async () => {
    const user = userEvent.setup();
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
      />,
    );

    fillTimeBlock('2026-12-12T19:00', '2026-12-12T19:30');
    await user.click(screen.getByRole('button', { name: '終了を30分早める' }));
    await user.click(getAddButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '終了日時は開始日時より後にしてください',
    );
    expect(getSaveButton()).toBeDisabled();
  });

  it('30分単位の検証と入力欄を離れたときの丸めを維持する', async () => {
    const user = userEvent.setup();
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
      />,
    );

    const start = screen.getByLabelText('開始', { exact: true });
    fillTimeBlock('2026-12-12T19:16', '2026-12-12T22:00');
    await user.click(getAddButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '30分単位で指定してください',
    );

    fireEvent.blur(start);
    expect(start).toHaveValue('2026-12-12T19:30');
    await user.click(getAddButton());
    expect(
      screen.getByRole('heading', {
        name: 'あなたのスケジュール 2件',
        level: 2,
      }),
    ).toBeVisible();
  });

  it('追加したスケジュールを一覧に出し、保存バーから提出できる', async () => {
    const user = userEvent.setup();
    const request = Promise.withResolvers<ReturnType<typeof savedRows>>();
    const onSaveTimeBlocks = vi.fn(() => request.promise);
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
        onSaveTimeBlocks={onSaveTimeBlocks}
      />,
    );
    expect(screen.getByRole('button', { name: '提出を保存' })).toBe(
      getSaveButton(),
    );
    expect(getSaveButton()).toBeDisabled();
    expect(getStatus()).toHaveTextContent('11月26日に提出済み');
    expect(getBar()).toHaveTextContent('合計 3時間 / 1件');
    expect(
      within(getBar()).getByRole('link', { name: 'キャンセル' }),
    ).toHaveAttribute('href', '/sessions');

    fillTimeBlock('2026-12-12T19:30', '2026-12-12T22:00');
    await user.click(getAddButton());

    expect(
      screen.getByRole('heading', {
        name: 'あなたのスケジュール 2件',
        level: 2,
      }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: /12.*12.*19:30から22:00を削除/ }),
    ).toBeVisible();
    expect(getBar()).toHaveTextContent('合計 5時間30分 / 2件');
    expect(getStatus()).toHaveTextContent('未保存の変更があります');
    const editor = screen.getByRole('region', { name: /に追加$/ });
    const ownSchedule = screen
      .getByRole('heading', { name: 'あなたのスケジュール 2件', level: 2 })
      .closest('[data-browse-panel]');
    await user.click(getSaveButton());
    expect(editor).toHaveAttribute('aria-busy', 'true');
    expect(ownSchedule).toHaveAttribute('aria-busy', 'true');

    await act(async () => request.resolve(savedRows([myBlock, addedBlock])));
    expect(editor).toHaveAttribute('aria-busy', 'false');
    expect(ownSchedule).toHaveAttribute('aria-busy', 'false');

    expect(onSaveTimeBlocks).toHaveBeenCalledExactlyOnceWith(
      [myBlock, addedBlock],
      workspaceData.myLastSubmittedAt,
      false,
    );
    expect(
      await within(getBar()).findByText('スケジュールを保存しました。'),
    ).toBeVisible();
    expect(
      await within(getBar()).findByRole('button', { name: '提出を保存' }),
    ).toBeDisabled();
    expect(within(getBar()).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('同じ時間帯をフォームから追加しようとすると重複エラーを表示する', async () => {
    const user = userEvent.setup();
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
      />,
    );

    fillTimeBlock('2026-12-12T13:00', '2026-12-12T16:00');
    await user.click(getAddButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '既存のスケジュールと時間が重複しています',
    );
    expect(
      screen.getByRole('heading', {
        name: 'あなたのスケジュール 1件',
        level: 2,
      }),
    ).toBeVisible();
  });

  it('選んだ日の時間帯を人ごとに表示し、チップで追加と解除ができる', async () => {
    const user = userEvent.setup();
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
      />,
    );
    const sidebar = getSidebar();

    expect(sidebar.getByRole('heading', { level: 2 })).toHaveTextContent(
      '他の人のスケジュール',
    );
    expect(sidebar.getByText(/12月12日.*提出 3 \/ 4人/)).toBeVisible();
    expect(sidebar.queryByText('自分の名前')).not.toBeInTheDocument();
    expect(
      sidebar.getByText('この日は参加できる時間がありません'),
    ).toBeVisible();
    expect(sidebar.getByText('まだ提出していません')).toBeVisible();
    expect(
      sidebar.getByRole('button', { name: '23:00〜翌01:00' }),
    ).toBeVisible();

    const slots = sidebar.getByRole('group', { name: '佐藤' });
    expect(slots).toBeInstanceOf(HTMLFieldSetElement);
    const chip = () =>
      within(slots).getByRole('button', { name: '19:30〜22:00' });
    expect(chip()).toHaveAttribute('aria-pressed', 'false');
    await user.click(chip());
    expect(chip()).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('heading', {
        name: 'あなたのスケジュール 2件',
        level: 2,
      }),
    ).toBeVisible();
    await user.click(chip());
    expect(chip()).toHaveAttribute('aria-pressed', 'false');
    expect(
      screen.getByRole('heading', {
        name: 'あなたのスケジュール 1件',
        level: 2,
      }),
    ).toBeVisible();
    expect(getStatus()).toHaveTextContent('11月26日に提出済み');

    await user.click(
      screen.getByRole('button', { name: /^12月13日 .*他1人が参加可能$/ }),
    );
    expect(sidebar.getByText(/12月13日.*提出 3 \/ 4人/)).toBeVisible();
    expect(
      sidebar.queryByRole('button', { name: /19:30.*22:00/ }),
    ).not.toBeInTheDocument();
    expect(sidebar.getByRole('button', { name: /18:00.*21:00/ })).toBeVisible();
  });

  it('同じ日の時間帯をチップで追加しても入力中の時刻を保持する', async () => {
    const user = userEvent.setup();
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
      />,
    );

    const start = screen.getByLabelText('開始', { exact: true });
    const end = screen.getByLabelText('終了', { exact: true });
    fillTimeBlock('2026-12-12T09:30', '2026-12-12T11:30');

    await user.click(
      getSidebar().getByRole('button', { name: /19:30.*22:00/ }),
    );
    expect(start).toHaveValue('2026-12-12T09:30');
    expect(end).toHaveValue('2026-12-12T11:30');

    await user.click(
      screen.getByRole('button', { name: /^12月13日 .*他1人が参加可能$/ }),
    );
    expect(start).toHaveValue('2026-12-13T09:00');
    expect(end).toHaveValue('2026-12-13T12:00');
  });

  it('削除後に次の行、前の行、最後は件数見出しにフォーカスを移す', async () => {
    const user = userEvent.setup();
    const overnightBlock = makeBlock('2026-12-12T23:00', '2026-12-13T01:00');
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={{
          ...workspaceData,
          myAvailabilityTimeBlocks: [myBlock, addedBlock, overnightBlock].map(
            (block, index) => makeRow(block, myId, index),
          ),
        }}
        cancelHref="/sessions"
      />,
    );

    const first = screen.getByRole('button', { name: /13:00から16:00を削除$/ });
    const middle = screen.getByRole('button', {
      name: /19:30から22:00を削除$/,
    });
    const last = screen.getByRole('button', {
      name: /23:00から.*01:00を削除$/,
    });
    await user.click(first);
    expect(middle).toHaveFocus();
    await user.click(last);
    expect(middle).toHaveFocus();
    await user.click(middle);
    expect(
      screen.getByRole('heading', {
        name: 'あなたのスケジュール 0件',
        level: 2,
      }),
    ).toHaveFocus();
  });

  it('本人が未提出なら保存バーに未提出と表示する', () => {
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={{
          ...workspaceData,
          members: [
            { ...me, hasSubmitted: false },
            host,
            player,
            spectator,
            unsubmitted,
          ],
          myAvailabilityTimeBlocks: [],
          myLastSubmittedAt: null,
        }}
        cancelHref="/sessions"
      />,
    );

    expect(getStatus()).toHaveTextContent('未提出');
    expect(getBar()).toHaveTextContent('合計 0分 / 0件');
    expect(getSaveButton()).toBeDisabled();
  });

  it('保存失敗を通知し、編集中のスケジュールを保持して再試行できる', async () => {
    const user = userEvent.setup();
    const onSaveTimeBlocks = vi
      .fn(savedRows)
      .mockReturnValueOnce(err({ message: '時間帯を確認してください。' }));
    render(
      <SubmitAvailabilityWorkspace
        workspaceData={workspaceData}
        cancelHref="/sessions"
        onSaveTimeBlocks={onSaveTimeBlocks}
      />,
    );
    const bar = within(getBar());
    await user.click(
      getSidebar().getByRole('button', { name: /19:30.*22:00/ }),
    );
    await user.click(getSaveButton());

    expect(await bar.findByRole('alert')).toHaveTextContent(
      'スケジュールを保存できませんでした。時間帯を確認してください。',
    );
    expect(getStatus()).not.toHaveTextContent('スケジュールを保存しました。');
    expect(
      screen.getByRole('heading', {
        name: 'あなたのスケジュール 2件',
        level: 2,
      }),
    ).toBeVisible();

    await user.click(await bar.findByRole('button', { name: '提出を保存' }));
    expect(await bar.findByText('スケジュールを保存しました。')).toBeVisible();
    expect(bar.queryByRole('alert')).not.toBeInTheDocument();
    expect(onSaveTimeBlocks).toHaveBeenCalledTimes(2);
    const saved = [
      [myBlock, addedBlock],
      workspaceData.myLastSubmittedAt,
      false,
    ];
    expect(onSaveTimeBlocks.mock.calls).toEqual([saved, saved]);
  });
});
