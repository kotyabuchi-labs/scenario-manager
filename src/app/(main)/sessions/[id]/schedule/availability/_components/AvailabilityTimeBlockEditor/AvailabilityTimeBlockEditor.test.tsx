import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AvailabilityTimeBlockEditor } from './AvailabilityTimeBlockEditor';

import { BrowsePanelHeader } from '@/components/blocks/BrowsePanel';

const date = new Date('2026-12-12T10:00+09:00');

describe('時間帯の入力', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('今日を選んだときは、過ぎた時刻でなく次の30分の境目から始める', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const openAt = (now: string) => {
      vi.setSystemTime(new Date(now));
      const { unmount } = render(
        <AvailabilityTimeBlockEditor
          // カレンダーは、選んだ日をその日の0時で渡す
          selectedDate={new Date('2026-12-12T00:00+09:00')}
          onAddTimeBlock={vi.fn(() => ({ ok: true as const }))}
          header={<BrowsePanelHeader id="panel-title" title="時間帯の指定" />}
          labelledBy="panel-title"
          actionLabel="追加する"
          actionPlacement="inline"
        />,
      );
      const { value } = screen.getByLabelText<HTMLInputElement>('開始');
      unmount();
      return value;
    };
    expect(openAt('2026-12-12T20:10+09:00')).toBe('2026-12-12T20:30');
    expect(openAt('2026-12-12T20:40+09:00')).toBe('2026-12-12T21:00');
    // 9時より前と、別の日は、9時から始める
    expect(openAt('2026-12-12T07:10+09:00')).toBe('2026-12-12T09:00');
    expect(openAt('2026-12-11T20:10+09:00')).toBe('2026-12-12T09:00');
  });

  it('指定された見出しと補足で領域を表示し、調整後の時間帯を追加する', async () => {
    const user = userEvent.setup();
    const onAddTimeBlock = vi.fn(() => ({ ok: true as const }));
    render(
      <AvailabilityTimeBlockEditor
        selectedDate={date}
        onAddTimeBlock={onAddTimeBlock}
        header={
          <BrowsePanelHeader
            id="editor-title"
            title="時間を入力"
            description="開始と終了を指定してください"
          />
        }
        labelledBy="editor-title"
        actionLabel="時間帯を追加"
        actionPlacement="below"
        showTimeControls
      />,
    );
    const editor = within(screen.getByRole('region', { name: '時間を入力' }));

    expect(editor.getByText('開始と終了を指定してください')).toBeVisible();
    await user.click(
      editor.getByRole('button', { name: '開始を30分遅らせる' }),
    );
    expect(editor.getByLabelText('開始')).toHaveValue('2026-12-12T10:30');
    expect(editor.getByRole('status')).toHaveTextContent('長さ 2時間30分');

    await user.click(editor.getByRole('button', { name: '時間帯を追加' }));
    expect(onAddTimeBlock).toHaveBeenCalledWith({
      startAt: new Date('2026-12-12T10:30+09:00').toISOString(),
      endAt: new Date('2026-12-12T13:00+09:00').toISOString(),
    });
  });

  it('見出しで面を名前付きにし、無効状態を入力と追加ボタンに伝える', () => {
    render(
      <AvailabilityTimeBlockEditor
        selectedDate={date}
        onAddTimeBlock={vi.fn(() => ({ ok: true as const }))}
        header={<BrowsePanelHeader id="panel-title" title="時間帯の指定" />}
        labelledBy="panel-title"
        actionLabel="追加する"
        actionPlacement="inline"
        isPending
      />,
    );
    const panel = screen.getByRole('region', { name: '時間帯の指定' });
    expect(panel).toHaveAttribute('data-browse-panel');
    expect(panel).toHaveAttribute('aria-busy', 'true');
    expect(panel).toHaveAttribute('aria-labelledby', 'panel-title');
    expect(
      within(panel).getByRole('heading', { name: '時間帯の指定' }),
    ).toHaveAttribute('id', 'panel-title');
    expect(within(panel).getByLabelText('開始')).toBeDisabled();
    expect(within(panel).getByLabelText('終了')).toBeDisabled();
    expect(
      within(panel).getByRole('button', { name: '追加する' }),
    ).toBeDisabled();
    expect(
      within(panel).queryByRole('button', { name: /30分/ }),
    ).not.toBeInTheDocument();
  });
});
