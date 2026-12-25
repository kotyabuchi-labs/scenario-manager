import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { systems, tags } from '../../_components/ScenarioListPanel/fixtures';
import { createScenarioAction } from '../actions';
import { ScenarioForm } from './ScenarioForm';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { HandoutTypes } from '@/db/enum';
import { ok } from '@/types/result';

import type { ComponentProps } from 'react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));

vi.mock('../actions', () => ({
  createScenarioAction: vi.fn(),
}));
vi.mock('../../[id]/edit/actions', () => ({ updateScenarioAction: vi.fn() }));

const renderForm = (props?: Partial<ComponentProps<typeof ScenarioForm>>) =>
  render(<ScenarioForm systems={systems} tags={tags} {...props} />, {
    wrapper: createQueryTestWrapper({ queryClient: createTestQueryClient() }),
  });

describe('ScenarioForm', () => {
  beforeEach(() => {
    vi.mocked(createScenarioAction).mockReset();
  });

  it('必須項目を表示して送信時にエラーを出し、すべて入力すると目次を完了にする', async () => {
    const user = userEvent.setup();
    renderForm();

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
    expect(submit).toHaveAccessibleDescription(/^必須項目はすべて入力済みです/);
    expect(toc.getByRole('link', { name: '完了基本必須' })).toBeInTheDocument();
  });

  it('プレイ時間を分に換算してシナリオを登録する', async () => {
    const user = userEvent.setup();
    vi.mocked(createScenarioAction).mockResolvedValueOnce(
      ok({ scenarioId: 'scenario-id' }),
    );
    renderForm({
      defaultValues: {
        name: '深海より還る声',
        scenarioSystemId: 'coc7',
        handoutType: HandoutTypes.SECRET.value,
      },
    });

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

  it(
    '応答を受け取れないと、入力を保ったまま、結果を確認できなかったことと確かめ方を出す',
    { meta: { commonEvidence: ['scenario-new-unknown'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(createScenarioAction).mockRejectedValueOnce(
        new TypeError('Failed to fetch'),
      );
      render(<SystemMessage />);
      renderForm({
        defaultValues: {
          name: '深海より還る声',
          scenarioSystemId: 'coc7',
          handoutType: HandoutTypes.SECRET.value,
        },
      });
      await user.click(screen.getByRole('button', { name: '登録する' }));

      expect(
        await screen.findByText(
          '結果を確認できませんでした。シナリオの一覧を開いて、登録されているか確かめてください',
        ),
      ).toBeVisible();
      expect(screen.queryByText(/Failed to fetch/)).toBeNull();
      expect(screen.getByRole('textbox', { name: 'シナリオ名' })).toHaveValue(
        '深海より還る声',
      );
      expect(screen.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
        'href',
        '/scenarios',
      );
    },
  );

  it('シナリオ一覧へのリンクを表示する', () => {
    renderForm();

    expect(screen.getByRole('link', { name: 'キャンセル' })).toHaveAttribute(
      'href',
      '/scenarios',
    );
  });
});
