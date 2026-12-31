import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ScenarioSearchModal } from './ScenarioSearchModal';

import type { ScenarioSummary } from '../../interface';

vi.mock('../../actions', () => ({
  searchScenariosForSessionAction: vi.fn(),
}));

import { searchScenariosForSessionAction } from '../../actions';

const mockSearchAction = vi.mocked(searchScenariosForSessionAction);

const mockScenarios: ScenarioSummary[] = [
  {
    scenarioId: '01HTESTSCENARIO001AAAA',
    name: 'テストシナリオA',
    author: 'テスト作者A',
    systemName: 'クトゥルフ神話TRPG',
    systemColor: 'oklch(0.674 0.103 245)',
    minPlayer: 3,
    maxPlayer: 5,
    minPlaytime: 120,
    maxPlaytime: 180,
    handoutType: 'SECRET',
    scenarioImageUrl: null,
  },
  {
    scenarioId: '01HTESTSCENARIO002BBBB',
    name: 'テストシナリオB',
    author: 'テスト作者B',
    systemName: 'ソード・ワールド2.5',
    systemColor: 'oklch(0.674 0.103 153)',
    minPlayer: 2,
    maxPlayer: 4,
    minPlaytime: 60,
    maxPlaytime: 90,
    handoutType: 'PUBLIC',
    scenarioImageUrl: null,
  },
  {
    scenarioId: '01HTESTSCENARIO003CCCC',
    name: 'テストシナリオC',
    author: null,
    systemName: 'インセイン',
    systemColor: 'oklch(0.674 0.103 20)',
    minPlayer: null,
    maxPlayer: null,
    minPlaytime: null,
    maxPlaytime: null,
    handoutType: 'NONE',
    scenarioImageUrl: null,
  },
];

const defaultProps = {
  open: true,
  onOpenChange: vi.fn(),
  onSelect: vi.fn(),
  systems: [],
  invitedMembers: [],
};

describe('ScenarioSearchModal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockSearchAction.mockResolvedValue({ success: true, data: [] });
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  describe('表示', () => {
    it('open=true でモーダルが表示される', async () => {
      render(<ScenarioSearchModal {...defaultProps} />);

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('シナリオを選ぶ')).toBeInTheDocument();
    });

    it('open=false でモーダルが表示されない', () => {
      render(<ScenarioSearchModal {...defaultProps} open={false} />);

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('検索', () => {
    it('open=true でデフォルト条件の検索が実行される', async () => {
      render(<ScenarioSearchModal {...defaultProps} />);

      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      await act(async () => {
        await Promise.resolve();
      });

      expect(mockSearchAction).toHaveBeenCalledTimes(1);
      const [params] = mockSearchAction.mock.calls[0] ?? [];
      expect(params).toEqual(
        expect.objectContaining({
          smartFilters: {
            unplayedByPlayers: true,
            canKeeper: true,
            ownedByMembers: true,
          },
          invitedMembers: [],
        }),
      );
      expect(params).not.toHaveProperty('scenarioName');
      expect(params).not.toHaveProperty('scenarioId');
      expect(params).not.toHaveProperty('systemId');
    });

    it('open=false ではデフォルト検索が実行されない', async () => {
      render(<ScenarioSearchModal {...defaultProps} open={false} />);

      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      expect(mockSearchAction).not.toHaveBeenCalled();
    });

    it('検索入力でアクションがデバウンス後に呼ばれる', async () => {
      mockSearchAction.mockResolvedValue({
        success: true,
        data: mockScenarios,
      });

      render(<ScenarioSearchModal {...defaultProps} />);

      const input = screen.getByLabelText('シナリオ名で検索');

      fireEvent.change(input, { target: { value: 'テスト' } });

      // デバウンス前はまだ呼ばれていない
      expect(mockSearchAction).not.toHaveBeenCalledWith(
        expect.objectContaining({ scenarioName: 'テスト' }),
      );

      // デバウンス経過
      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      expect(mockSearchAction).toHaveBeenCalledWith(
        expect.objectContaining({ scenarioName: 'テスト' }),
      );
    });

    it(
      '検索語が空のときは新着のシナリオを並べ、検索すると見出しを消し、消すと新着に戻る',
      { meta: { criteria: ['sessions.new.scenario.latest'] } },
      async () => {
        mockSearchAction.mockResolvedValue({
          success: true,
          data: mockScenarios,
        });
        render(<ScenarioSearchModal {...defaultProps} />);
        const heading = { name: '新着シナリオ' };
        await act(async () => {
          vi.advanceTimersByTime(500);
        });
        expect(screen.getByRole('heading', heading)).toBeVisible();

        const input = screen.getByLabelText('シナリオ名で検索');
        fireEvent.change(input, { target: { value: 'テスト' } });
        expect(screen.queryByRole('heading', heading)).not.toBeInTheDocument();
        await act(async () => {
          vi.advanceTimersByTime(500);
        });

        mockSearchAction.mockClear();
        fireEvent.change(input, { target: { value: '' } });
        await act(async () => {
          vi.advanceTimersByTime(500);
        });
        expect(mockSearchAction).toHaveBeenCalledOnce();
        expect(mockSearchAction).not.toHaveBeenCalledWith(
          expect.objectContaining({ scenarioName: expect.anything() }),
        );
        expect(screen.getByRole('heading', heading)).toBeVisible();
      },
    );

    it.each([
      ['シナリオIDまたは詳細URLで検索', '01HTESTSCENARIO001AAAA'],
      ['シナリオ名で検索', 'テスト'],
    ])('%sの入力を消してフォーカスを戻せる', async (label, value) => {
      render(<ScenarioSearchModal {...defaultProps} />);
      const input = screen.getByLabelText(label);

      expect(
        screen.queryByRole('button', { name: '入力を消す' }),
      ).not.toBeInTheDocument();

      fireEvent.change(input, { target: { value } });
      const clearButton = screen.getByRole('button', { name: '入力を消す' });
      expect(clearButton).toHaveAttribute('aria-controls', input.id);
      fireEvent.click(clearButton);

      expect(input).toHaveValue('');
      expect(input).toHaveFocus();
      expect(clearButton).not.toBeInTheDocument();

      await act(async () => {
        vi.advanceTimersByTime(500);
      });
    });
  });

  describe('シナリオ選択', () => {
    it('シナリオ選択後に「選択」ボタンで onSelect コールバックが呼ばれる', async () => {
      const onSelect = vi.fn();
      mockSearchAction.mockResolvedValue({
        success: true,
        data: mockScenarios,
      });

      render(<ScenarioSearchModal {...defaultProps} onSelect={onSelect} />);

      // 検索して結果を表示
      const input = screen.getByLabelText('シナリオ名で検索');
      fireEvent.change(input, { target: { value: 'テスト' } });

      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      // Promiseの解決を待つ
      await act(async () => {
        await Promise.resolve();
      });

      const results = screen.getByRole('radiogroup', {
        name: 'シナリオの候補',
      });
      const firstScenario = within(results).getByRole('radio', {
        name: /テストシナリオA/,
        checked: false,
      });
      expect(firstScenario).toHaveTextContent('3〜5人');
      expect(firstScenario).toHaveTextContent('2〜3時間');
      expect(firstScenario).toHaveTextContent('テスト作者A');

      const secondScenario = within(results).getByRole('radio', {
        name: /テストシナリオB/,
        checked: false,
      });
      expect(secondScenario).toHaveTextContent('2〜4人');
      expect(secondScenario).toHaveTextContent('1〜2時間');
      expect(secondScenario).toHaveTextContent('テスト作者B');

      fireEvent.click(firstScenario);
      expect(firstScenario).toBeChecked();

      // 「選択」ボタンをクリック
      fireEvent.click(screen.getByRole('button', { name: /選択/ }));

      expect(onSelect).toHaveBeenCalledWith(mockScenarios[0]);
    });

    it('未選択時は「選択」ボタンが押せない', () => {
      render(<ScenarioSearchModal {...defaultProps} />);

      const confirmButton = screen.getByRole('button', { name: /選択/ });
      expect(confirmButton).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(confirmButton);
      expect(defaultProps.onSelect).not.toHaveBeenCalled();
    });

    it('シナリオを選択すると「選択」ボタンが有効になる', async () => {
      mockSearchAction.mockResolvedValue({
        success: true,
        data: mockScenarios,
      });

      render(<ScenarioSearchModal {...defaultProps} />);

      const confirmButton = screen.getByRole('button', { name: /選択/ });
      expect(confirmButton).toHaveAttribute('aria-disabled', 'true');

      // 検索して結果を表示
      const input = screen.getByLabelText('シナリオ名で検索');
      fireEvent.change(input, { target: { value: 'テスト' } });

      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      // Promiseの解決を待つ
      await act(async () => {
        await Promise.resolve();
      });

      fireEvent.click(screen.getByRole('radio', { name: /テストシナリオA/ }));
      expect(confirmButton).not.toHaveAttribute('aria-disabled', 'true');
    });

    it('矢印キーでフォーカスと選択を移動し Enter で確定する', async () => {
      const onSelect = vi.fn();
      mockSearchAction.mockResolvedValue({
        success: true,
        data: mockScenarios,
      });

      render(<ScenarioSearchModal {...defaultProps} onSelect={onSelect} />);
      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      const results = screen.getByRole('radiogroup', {
        name: 'シナリオの候補',
      });
      const firstScenario = within(results).getByRole('radio', {
        name: /テストシナリオA/,
      });
      const secondScenario = within(results).getByRole('radio', {
        name: /テストシナリオB/,
      });
      const lastScenario = within(results).getByRole('radio', {
        name: /テストシナリオC/,
      });

      expect(firstScenario).toHaveAttribute('tabindex', '0');
      expect(secondScenario).toHaveAttribute('tabindex', '-1');
      firstScenario.focus();

      fireEvent.keyDown(firstScenario, { key: 'ArrowUp' });
      expect(lastScenario).toHaveFocus();
      expect(lastScenario).toBeChecked();
      expect(firstScenario).toHaveAttribute('tabindex', '-1');
      expect(lastScenario).toHaveAttribute('tabindex', '0');

      fireEvent.keyDown(lastScenario, { key: 'ArrowDown' });
      expect(firstScenario).toHaveFocus();
      expect(firstScenario).toBeChecked();
      expect(lastScenario).not.toBeChecked();
      expect(onSelect).not.toHaveBeenCalled();

      fireEvent.keyDown(firstScenario, { key: 'Enter' });
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(mockScenarios[0]);
    });
  });
});
