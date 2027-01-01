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
import { err, ok } from '@/types/result';

import type { ComponentProps } from 'react';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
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
    push.mockReset();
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
    vi.mocked(createScenarioAction).mockResolvedValueOnce(ok(undefined));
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
        expect.any(String),
        expect.objectContaining({ minPlaytime: 120, maxPlaytime: 180 }),
      );
    });
  });

  describe('応答を受け取れないとき', () => {
    const UNKNOWN =
      'サーバーに接続できず、シナリオを登録できたか確認できませんでした';
    const lost = () => Promise.reject(new TypeError('Failed to fetch'));
    const openFilled = () => {
      const user = userEvent.setup();
      render(<SystemMessage />);
      renderForm({
        defaultValues: {
          name: '深海より還る声',
          scenarioSystemId: 'coc7',
          handoutType: HandoutTypes.SECRET.value,
        },
      });
      const submit = async () =>
        user.click(await screen.findByRole('button', { name: '登録する' }));
      return { user, submit };
    };
    const sentIds = () =>
      vi.mocked(createScenarioAction).mock.calls.map(([id]) => id);

    it(
      '裏で同じ ID で送り直し、成功が届けば登録したシナリオの詳細へ移る',
      { meta: { criteria: ['scenarios.new.error.answer-lost'] } },
      async () => {
        vi.mocked(createScenarioAction)
          .mockImplementationOnce(lost)
          .mockResolvedValueOnce(ok(undefined));
        const { submit } = openFilled();
        await submit();

        expect(await screen.findByText('シナリオを登録しました')).toBeVisible();
        const [first, second] = sentIds();
        expect(sentIds()).toHaveLength(2);
        expect(second).toBe(first);
        expect(push).toHaveBeenCalledExactlyOnceWith(`/scenarios/${first}`);
      },
    );

    it(
      '送り直しても届かないと、入力を保ったまま知らせ、同じ入力なら同じ ID で、変えたら新しい ID で送る',
      {
        meta: {
          criteria: ['scenarios.new.error.no-answer'],
          commonEvidence: ['scenario-new-unknown'],
        },
      },
      async () => {
        vi.mocked(createScenarioAction).mockImplementation(lost);
        const { user, submit } = openFilled();
        await submit();

        expect(await screen.findByText(UNKNOWN)).toBeVisible();
        expect(screen.queryByText(/Failed to fetch/)).toBeNull();
        expect(push).not.toHaveBeenCalled();
        const name = screen.getByRole('textbox', { name: 'シナリオ名' });
        expect(name).toHaveValue('深海より還る声');
        const [first] = sentIds();
        expect(new Set(sentIds())).toEqual(new Set([first]));

        vi.mocked(createScenarioAction).mockClear();
        await submit();
        expect(await screen.findByText(UNKNOWN)).toBeVisible();
        expect(new Set(sentIds())).toEqual(new Set([first]));

        vi.mocked(createScenarioAction)
          .mockReset()
          .mockResolvedValueOnce(ok(undefined));
        await user.type(name, '2');
        await submit();
        expect(await screen.findByText('シナリオを登録しました')).toBeVisible();
        expect(sentIds()).toHaveLength(1);
        expect(sentIds()).not.toContain(first);
      },
    );

    it('結果が分からないまま押し直して失敗が届いても、次も同じ ID で送る', async () => {
      vi.mocked(createScenarioAction).mockImplementation(lost);
      const { submit } = openFilled();
      await submit();
      expect(await screen.findByText(UNKNOWN)).toBeVisible();
      const failed = 'シナリオを登録できませんでした';
      vi.mocked(createScenarioAction).mockResolvedValue(
        err({ message: failed }),
      );
      await submit();
      expect(await screen.findByText(failed)).toBeVisible();
      vi.mocked(createScenarioAction).mockResolvedValue(ok(undefined));
      await submit();

      expect(await screen.findByText('シナリオを登録しました')).toBeVisible();
      expect(new Set(sentIds()).size).toBe(1);
    });

    it('ID がほかのシナリオと重なっていたら、知らせずに新しい ID で1回だけやり直す', async () => {
      vi.mocked(createScenarioAction)
        .mockResolvedValueOnce(
          err({ message: 'シナリオを登録できませんでした', isIdTaken: true }),
        )
        .mockResolvedValueOnce(ok(undefined));
      const { submit } = openFilled();
      await submit();

      expect(await screen.findByText('シナリオを登録しました')).toBeVisible();
      const [first, second] = sentIds();
      expect(sentIds()).toHaveLength(2);
      expect(second).not.toBe(first);
      expect(push).toHaveBeenCalledExactlyOnceWith(`/scenarios/${second}`);
    });
  });

  it('シナリオ一覧へのリンクを表示する', () => {
    renderForm();

    expect(screen.getByRole('link', { name: 'キャンセル' })).toHaveAttribute(
      'href',
      '/scenarios',
    );
  });
});
