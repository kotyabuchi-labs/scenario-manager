import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ScheduleConfirmContent } from '../../../confirm/_components/ScheduleConfirmContent';
import meta, {
  BelowMinimum,
  NoCandidates,
  NotSubmitted,
  OverlapError,
  Selected,
} from '../../../confirm/ScheduleConfirmPage.stories';

import { err, ok } from '@/types/result';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const getRecommendations = () =>
  within(screen.getByRole('region', { name: 'おすすめ候補' }));
const getSelectedSchedule = () =>
  within(screen.getByRole('region', { name: '選択中の日程' }));
const getActionBar = () =>
  within(screen.getByRole('region', { name: '選択内容と操作' }));
const getAddSchedulePanel = () =>
  screen.getByRole('region', { name: '日程を追加' });

/** Storyの候補日は来年の日付なので、曜日は年によって変わる。 */
const DEC_7_TIMELINE = /^12月7日（[日月火水木金土]）の参加できる時間$/;
const DEC_9_TIMELINE = /^12月9日（[日月火水木金土]）の参加できる時間$/;

describe('日程の確定の作業面', () => {
  it('ページ見出し、カレンダー、タイムラインと自由追加を表示する', () => {
    render(<ScheduleConfirmContent {...meta.args} />);

    const panel = within(
      screen.getByRole('region', { name: /^日程を確定する$/ }),
    );
    expect(
      panel.getByRole('heading', { level: 1, name: '日程を確定する' }),
    ).toBeVisible();
    expect(
      panel.getByRole('link', { name: /^セッション詳細に戻る$/ }),
    ).toHaveAttribute('href', `/sessions/${meta.args.workspaceData.sessionId}`);
    expect(panel.getByText(meta.args.workspaceData.sessionName)).toBeVisible();
    expect(panel.getByText('スケジュールの提出 3 / 3人')).toBeVisible();
    const calendar = panel.getByRole('region', { name: '日程確定カレンダー' });
    const calendarHeading = within(calendar).getByRole('heading', {
      level: 2,
      name: '日程確定カレンダー',
    });
    expect(calendarHeading).toBeVisible();
    expect(calendar).toHaveAttribute('aria-labelledby', calendarHeading.id);
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: DEC_7_TIMELINE,
      }),
    ).toBeVisible();
    const addHeading = screen.getByRole('heading', {
      level: 2,
      name: '日程を追加',
    });
    expect(addHeading).toBeVisible();
    expect(addHeading.id).not.toBe('');
    const editorPanel = getAddSchedulePanel();
    expect(editorPanel).toHaveAttribute('data-browse-panel');
    expect(editorPanel).toHaveAttribute('aria-labelledby', addHeading.id);
    expect(within(editorPanel).getByLabelText('開始')).toBeVisible();

    const day = screen.getByRole('button', {
      name: /12月7日(?:（今日）)? 全員 必須参加者2\/2人が参加可能/,
    });
    expect(day).toHaveAttribute('data-level', '3');
    expect(day).toHaveTextContent('2/2');

    const legend = screen.getByRole('list', {
      name: '参加できる必須参加者の凡例',
    });
    expect(
      within(legend)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['1人以上', '半数以上', '全員']);
  });

  it('確定の各セクションを独立した面として表示する', () => {
    render(<ScheduleConfirmContent {...meta.args} />);

    for (const name of [
      '日程確定カレンダー',
      DEC_7_TIMELINE,
      '日程を追加',
      'おすすめ候補',
      '選択中の日程',
    ]) {
      const panel = screen.getByRole('region', { name });
      expect(panel).toHaveAttribute('data-browse-panel', 'filter');
      expect(panel.parentElement?.closest('[data-browse-panel]')).toBeNull();
    }
  });

  it('ドロワーでも候補と選択中の日程を別々の面として表示する', async () => {
    const user = userEvent.setup();
    render(<ScheduleConfirmContent {...meta.args} />);

    await user.click(
      getActionBar().getByRole('button', { name: /^おすすめ \(/ }),
    );
    const drawer = await screen.findByRole('dialog', {
      name: '候補と選択中の日程',
    });
    for (const name of ['おすすめ候補', '選択中の日程']) {
      const panel = within(drawer).getByRole('region', { name });
      expect(panel).toHaveAttribute('data-browse-panel', 'filter');
      expect(panel.parentElement?.closest('[data-browse-panel]')).toBeNull();
    }
  });

  it('日を選び直すと必須参加者のタイムラインが変わる', async () => {
    const user = userEvent.setup();
    render(<ScheduleConfirmContent {...meta.args} />);

    await user.click(
      screen.getByRole('button', { name: /12月9日 全員 必須参加者2\/2人/ }),
    );

    const timeline = within(
      screen.getByRole('region', { name: DEC_9_TIMELINE }),
    );
    expect(
      timeline.getByRole('img', { name: '全員（必須） 21:00から翌1:00' }),
    ).toBeVisible();
  });

  it('候補が無いことと未選択を示し、日程の確定を無効にする', () => {
    render(<ScheduleConfirmContent {...meta.args} {...NoCandidates.args} />);

    expect(
      getRecommendations().getByRole('progressbar', {
        name: 'スケジュールの提出',
      }),
    ).toBeVisible();
    expect(
      getSelectedSchedule().getByText('日程がまだ選択されていません。'),
    ).toBeVisible();
    expect(getActionBar().getByText(/選択中/)).toHaveTextContent(
      '選択中 0分 / 最低 4時間',
    );
    expect(
      getActionBar().getByRole('button', { name: '日程を確定' }),
    ).toBeDisabled();
  });

  it('候補を元の順序で表示し、必須参加者・観戦者と理由を読める', () => {
    render(<ScheduleConfirmContent {...meta.args} />);

    const candidates = getRecommendations();
    const buttons = candidates.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    const [first, second, combo] = buttons;
    expect(first).toHaveTextContent('必須参加者 2/2・観戦 1/1');
    expect(first).toHaveTextContent('全ユーザー参加可・共通3時間');
    expect(second).toHaveTextContent('必須参加者 2/2・観戦 0/1');
    expect(combo).toHaveTextContent('2件セット / 合計 7時間');
  });

  it('候補を選択・解除すると押下状態とセットの一部選択状態が変わる', async () => {
    const user = userEvent.setup();
    render(<ScheduleConfirmContent {...meta.args} />);

    const candidates = getRecommendations();
    const first = candidates.getByRole('button', { name: /観戦 1\/1/ });
    const combo = candidates.getByRole('button', { name: /2件セット/ });
    expect(first).toHaveAttribute('aria-pressed', 'false');
    expect(combo).toHaveAttribute('aria-pressed', 'false');

    await user.click(first);
    expect(first).toHaveAttribute('aria-pressed', 'true');
    expect(combo).toHaveAttribute('aria-pressed', 'mixed');
    expect(getActionBar().getByText(/選択中/)).toHaveTextContent(
      '選択中 3時間 / 最低 4時間',
    );
    expect(getActionBar().getByText('時間不足')).toBeVisible();

    await user.click(combo);
    expect(combo).toHaveAttribute('aria-pressed', 'true');
    expect(getActionBar().getByText(/選択中/)).toHaveTextContent(
      '選択中 7時間 / 最低 4時間',
    );
    expect(getActionBar().getByText('最低時間達成')).toBeVisible();

    await user.click(combo);
    expect(first).toHaveAttribute('aria-pressed', 'false');
    expect(combo).toHaveAttribute('aria-pressed', 'false');
    expect(
      getSelectedSchedule().getByText('日程がまだ選択されていません。'),
    ).toBeVisible();
  });

  it('保存時と候補の日時書式が異なっても、同じ時間帯を選択済みと表示する', () => {
    render(<ScheduleConfirmContent {...meta.args} {...BelowMinimum.args} />);

    const candidates = getRecommendations();
    expect(
      candidates.getByRole('button', { name: /観戦 1\/1/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      candidates.getByRole('button', { name: /2件セット/ }),
    ).toHaveAttribute('aria-pressed', 'mixed');
  });

  it('手入力した日程を選択中の一覧から削除できる', async () => {
    const user = userEvent.setup();
    render(<ScheduleConfirmContent {...meta.args} />);
    const addButton = screen.getByRole('button', { name: /^追加$/ });
    await user.click(addButton);
    const selected = getSelectedSchedule();
    const removeButton = selected.getByRole('button', {
      name: /19:00から22:00を削除/,
    });
    expect(removeButton).toBeVisible();

    await user.click(removeButton);
    expect(selected.getByText('日程がまだ選択されていません。')).toBeVisible();
    const heading = selected.getByRole('heading', { name: '選択中の日程' });
    expect(heading).toHaveAttribute('tabindex', '-1');
    expect(heading).toHaveFocus();
  });

  it('キーボードで日程を削除すると次の日程の削除ボタンにフォーカスを移す', async () => {
    const user = userEvent.setup();
    render(<ScheduleConfirmContent {...meta.args} {...Selected.args} />);
    const selected = getSelectedSchedule();
    const firstRemove = selected.getByRole('button', {
      name: /19:00から22:00を削除/,
    });
    const nextRemove = selected.getByRole('button', { name: /21:00から/ });

    firstRemove.focus();
    await user.keyboard('{Enter}');

    expect(firstRemove).not.toBeInTheDocument();
    expect(nextRemove).toHaveFocus();
  });

  it('削除した日程の次に項目がないときは選択中の日程の見出しにフォーカスを移す', async () => {
    const user = userEvent.setup();
    render(<ScheduleConfirmContent {...meta.args} {...Selected.args} />);
    const selected = getSelectedSchedule();
    const lastRemove = selected.getByRole('button', { name: /21:00から/ });

    lastRemove.focus();
    await user.keyboard('{Enter}');

    expect(lastRemove).not.toBeInTheDocument();
    expect(selected.getAllByRole('listitem')).toHaveLength(1);
    expect(
      selected.getByRole('heading', { name: '選択中の日程' }),
    ).toHaveFocus();
  });

  it('重複する候補を押すと警告を表示し、選択中の日程を保つ', async () => {
    const user = userEvent.setup();
    render(<ScheduleConfirmContent {...meta.args} {...OverlapError.args} />);

    const candidates = getRecommendations();
    const overlap = candidates.getByRole('button', { name: /重複する候補/ });
    await user.click(overlap);

    expect(candidates.getByRole('alert')).toHaveTextContent(
      '選択中の日程と時間が重複',
    );
    expect(overlap).toHaveAttribute('aria-pressed', 'false');
    expect(getSelectedSchedule().getAllByRole('listitem')).toHaveLength(1);
  });

  it('確定バーから選択中の日程を保存し、結果を通知する', async () => {
    const user = userEvent.setup();
    const response = ok([]);
    const request = Promise.withResolvers<typeof response>();
    const onConfirmTimeBlocks = vi.fn(() => request.promise);
    render(
      <ScheduleConfirmContent
        {...meta.args}
        {...BelowMinimum.args}
        onConfirmTimeBlocks={onConfirmTimeBlocks}
      />,
    );

    const bar = getActionBar();
    expect(bar.getByRole('link', { name: 'キャンセル' })).toHaveAttribute(
      'href',
      meta.args.cancelHref,
    );
    const editor = getAddSchedulePanel();
    const selection = screen.getByRole('region', { name: '選択中の日程' });
    await user.click(bar.getByRole('button', { name: '日程を確定' }));
    expect(editor).toHaveAttribute('aria-busy', 'true');
    expect(selection).toHaveAttribute('aria-busy', 'true');

    await act(async () => request.resolve(response));
    expect(editor).toHaveAttribute('aria-busy', 'false');
    expect(selection).toHaveAttribute('aria-busy', 'false');

    expect(onConfirmTimeBlocks).toHaveBeenCalledExactlyOnceWith(
      [{ startAt: expect.any(String), endAt: expect.any(String) }],
      expect.any(String),
      false,
    );
    expect(await bar.findByText('確定日程を保存しました。')).toBe(
      bar.getByRole('status'),
    );
    expect(bar.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('確定に失敗した場合は警告を表示し、選択中の日程を保つ', async () => {
    const user = userEvent.setup();
    const onConfirmTimeBlocks = vi
      .fn()
      .mockResolvedValue(err({ message: '日程を確定できませんでした' }));
    render(
      <ScheduleConfirmContent
        {...meta.args}
        {...BelowMinimum.args}
        onConfirmTimeBlocks={onConfirmTimeBlocks}
      />,
    );

    const bar = getActionBar();
    await user.click(bar.getByRole('button', { name: '日程を確定' }));

    expect(await bar.findByRole('alert')).toHaveTextContent(
      '日程を確定できませんでした',
    );
    expect(bar.getByRole('status')).toBeEmptyDOMElement();
    expect(getSelectedSchedule().getAllByRole('listitem')).toHaveLength(1);
  });

  it('観戦者を含む対象者の提出状況を見出しに表示する', () => {
    render(<ScheduleConfirmContent {...meta.args} {...NotSubmitted.args} />);

    expect(
      screen.getByText('スケジュールの提出 2 / 3人（かいさんが未提出）'),
    ).toBeVisible();
  });
});
