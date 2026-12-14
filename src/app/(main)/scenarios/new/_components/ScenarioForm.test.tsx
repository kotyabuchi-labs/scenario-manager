import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { systems, tags } from '../../_components/ScenarioListPanel/fixtures';
import { createScenarioAction } from '../actions';
import { ScenarioForm } from './ScenarioForm';

import { HandoutTypes } from '@/db/enum';
import { ok } from '@/types/result';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('../actions', () => ({
  createScenarioAction: vi.fn(),
}));

describe('ScenarioForm', () => {
  beforeEach(() => {
    vi.mocked(createScenarioAction).mockReset();
  });

  it('必須項目を表示して送信時にエラーを出し、すべて入力すると目次を完了にする', async () => {
    const user = userEvent.setup();
    render(<ScenarioForm systems={systems} tags={tags} />);

    const submit = screen.getByRole('button', { name: '登録する' });
    const status = screen.getByRole('status');
    const toc = within(screen.getByRole('navigation', { name: '目次' }));
    const name = screen.getByRole('textbox', { name: 'シナリオ名' });
    const system = screen.getByRole('combobox', { name: 'ゲームシステム' });
    const handout = screen.getByRole('radiogroup', {
      name: 'ハンドアウト形式',
    });
    expect(toc.getByRole('link', { name: '基本必須' })).toBeInTheDocument();
    expect(submit).toHaveAttribute('aria-disabled', 'true');

    await user.click(submit);

    await waitFor(() => {
      expect(name).toHaveAccessibleDescription('シナリオ名は必須です');
      expect(system).toHaveAccessibleDescription('システムを選択してください');
      expect(handout).toHaveAccessibleDescription(
        'ハンドアウト形式を選択してください',
      );
    });
    expect(status).toHaveTextContent(
      '登録できません。シナリオ名・ゲームシステム・ハンドアウト形式を入力してください',
    );
    expect(createScenarioAction).not.toHaveBeenCalled();

    await user.type(name, '深海より還る声');
    await user.click(system);
    await user.click(
      await screen.findByRole('option', { name: 'クトゥルフ神話TRPG' }),
    );
    await user.click(within(handout).getByRole('radio', { name: '秘匿' }));

    expect(submit).not.toHaveAttribute('aria-disabled');
    expect(status).toBeEmptyDOMElement();
    expect(submit).toHaveAccessibleDescription('必須項目はすべて入力済みです');
    expect(toc.getByRole('link', { name: '完了基本必須' })).toBeInTheDocument();
  });

  it('入力したシナリオ名を一覧のプレビューに反映する', async () => {
    const user = userEvent.setup();
    render(<ScenarioForm systems={systems} tags={tags} />);

    await user.type(
      screen.getByRole('textbox', { name: 'シナリオ名' }),
      '深海より還る声',
    );

    const preview = within(
      screen.getByRole('complementary', { name: '一覧での見え方' }),
    );
    expect(
      preview.getByRole('heading', { name: '深海より還る声', level: 3 }),
    ).toBeVisible();
  });

  it('BOOTHの配布URLを入力すると300ms後に読み込みの案内を表示する', () => {
    vi.useFakeTimers();
    try {
      render(<ScenarioForm systems={systems} tags={tags} />);

      const url = 'https://booth.pm/ja/items/12345';
      fireEvent.change(screen.getByRole('textbox', { name: '配布URL' }), {
        target: { value: url },
      });
      act(() => vi.advanceTimersByTime(299));
      expect(screen.queryByRole('note')).not.toBeInTheDocument();

      act(() => vi.advanceTimersByTime(1));
      const banner = within(screen.getByRole('note'));
      expect(
        banner.getByRole('link', { name: 'URLから読み込む' }),
      ).toHaveAttribute(
        'href',
        `/scenarios/import?url=${encodeURIComponent(url)}`,
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('プレイ時間を分に換算してシナリオを登録する', async () => {
    const user = userEvent.setup();
    vi.mocked(createScenarioAction).mockResolvedValueOnce(
      ok({ scenarioId: 'scenario-id' }),
    );
    render(
      <ScenarioForm
        systems={systems}
        tags={tags}
        defaultValues={{
          name: '深海より還る声',
          scenarioSystemId: 'coc7',
          handoutType: HandoutTypes.SECRET.value,
        }}
      />,
    );

    await user.type(
      screen.getByRole('spinbutton', { name: '最小プレイ時間（時間）' }),
      '2',
    );
    await user.type(
      screen.getByRole('spinbutton', { name: '最大プレイ時間（時間）' }),
      '3',
    );
    await user.click(screen.getByRole('button', { name: '登録する' }));

    await waitFor(() => {
      expect(createScenarioAction).toHaveBeenCalledWith(
        expect.objectContaining({ minPlaytime: 120, maxPlaytime: 180 }),
      );
    });
  });

  it('シナリオ一覧と配布ページの読み込み画面へのリンクを表示する', () => {
    render(<ScenarioForm systems={systems} tags={tags} />);

    expect(screen.getByRole('link', { name: 'キャンセル' })).toHaveAttribute(
      'href',
      '/scenarios',
    );
    expect(
      screen.getByRole('link', { name: 'URLから読み込む' }),
    ).toHaveAttribute('href', '/scenarios/import');
  });
});
