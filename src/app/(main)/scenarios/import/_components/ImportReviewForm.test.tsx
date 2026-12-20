import { composeStories } from '@storybook/react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fn } from 'storybook/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { boothParsed, taltoParsed } from '../__fixtures__/parsedScenario';
import { createImportedScenarioAction } from '../actions';
import * as stories from './ImportReviewForm.stories';

import { HandoutTypes } from '@/db/enum';
import { ok } from '@/types/result';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

vi.mock('../actions', () => ({
  createImportedScenarioAction: vi.fn(),
}));

const { Booth, Talto } = composeStories(stories);
const reviewStatusId = 'import-review-status';

const getReviewStatus = () =>
  screen.getAllByRole('status').find(({ id }) => id === reviewStatusId);

describe('ImportReviewForm', () => {
  beforeEach(() => {
    vi.mocked(createImportedScenarioAction).mockReset();
    push.mockClear();
  });

  it.each([
    { source: 'BOOTH', story: <Booth />, readCount: 4 },
    { source: 'TALTO（最大人数あり）', story: <Talto />, readCount: 1 },
    {
      source: 'TALTO（人数と時間なし）',
      story: <Talto parsed={{ ...taltoParsed, maxPlayer: null }} />,
      readCount: 0,
    },
  ])('$sourceの読み込み件数と未選択件数を表示する', ({ story, readCount }) => {
    render(story);

    const status = getReviewStatus();
    expect(status).toHaveTextContent(`${readCount}項目を読み込みました。`);
    expect(status).toHaveTextContent('残りの2項目を選ぶと登録できます。');
  });

  it('読み込んだ作者名を編集すると直したバッジに変わり、元の値に戻せる', async () => {
    const user = userEvent.setup();
    render(<Booth />);

    const section = within(
      screen.getByRole('region', { name: '読み込んだ項目' }),
    );
    const author = section.getByRole('textbox', { name: '作者名' });
    expect(author).toHaveValue('灯台文庫');
    expect(section.getAllByText('読み込み')).toHaveLength(6);

    await user.clear(author);
    await user.type(author, '修正した作者');

    expect(author).toHaveValue('修正した作者');
    expect(section.getByText('直した')).toBeVisible();
    expect(section.getAllByText('読み込み')).toHaveLength(5);

    await user.click(section.getByRole('button', { name: '作者名を元に戻す' }));

    expect(author).toHaveValue('灯台文庫');
    expect(section.queryByText('直した')).not.toBeInTheDocument();
    expect(section.getAllByText('読み込み')).toHaveLength(6);
  });

  it('必須項目が未選択なら登録せず、欄と送信の帯にエラーを出す', async () => {
    const user = userEvent.setup();
    render(<Booth />);

    const submit = screen.getByRole('button', { name: 'この内容で登録' });
    const system = screen.getByRole('combobox', { name: 'ゲームシステム' });
    const handout = screen.getByRole('radiogroup', {
      name: 'ハンドアウト形式',
    });
    const announcement = screen
      .getAllByRole('status')
      .find(({ id }) => id !== reviewStatusId);

    expect(submit).toHaveAttribute('aria-disabled', 'true');
    expect(announcement).toBeEmptyDOMElement();

    await user.click(submit);

    await waitFor(() => {
      expect(system).toHaveAccessibleDescription('システムを選択してください');
      expect(handout).toHaveAccessibleDescription(
        'ハンドアウト形式を選択してください',
      );
      expect(announcement).toHaveTextContent(
        /^登録できません。ゲームシステムとハンドアウト形式を選んでください$/,
      );
    });
    expect(createImportedScenarioAction).not.toHaveBeenCalled();
  });

  it('必須項目を選ぶと出所と整数時間に丸めたプレイ時間を分で登録し、詳細へ移る', async () => {
    const user = userEvent.setup();
    const scenarioId = 'imported-scenario-id';
    vi.mocked(createImportedScenarioAction).mockResolvedValueOnce(
      ok({ scenarioId }),
    );
    render(<Booth />);

    const system = screen.getByRole('combobox', { name: 'ゲームシステム' });
    await user.click(system);
    await user.click(
      await screen.findByRole('option', { name: 'クトゥルフ神話TRPG' }),
    );
    expect(getReviewStatus()).toHaveTextContent(
      '残りの1項目を選ぶと登録できます。',
    );

    const handout = screen.getByRole('radiogroup', {
      name: 'ハンドアウト形式',
    });
    await user.click(within(handout).getByRole('radio', { name: '秘匿' }));

    const submit = screen.getByRole('button', { name: 'この内容で登録' });
    expect(submit).not.toHaveAttribute('aria-disabled');
    expect(getReviewStatus()).toHaveTextContent(/^4項目を読み込みました。$/);
    await user.click(submit);

    await waitFor(() => {
      expect(push).toHaveBeenCalledExactlyOnceWith(`/scenarios/${scenarioId}`);
    });
    expect(createImportedScenarioAction).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        scenarioSystemId: 'coc',
        handoutType: HandoutTypes.SECRET.value,
        sourceType: 'booth',
        sourceUrl: boothParsed.sourceUrl,
        distributeUrl: boothParsed.sourceUrl,
        // 1.5時間と3.5時間を2時間と4時間に四捨五入してから分に換算する。
        minPlaytime: 120,
        maxPlaytime: 240,
      }),
    );
  });

  it('URLを入れ直すボタンを押すとonBackを呼ぶ', async () => {
    const user = userEvent.setup();
    const onBack = fn();
    render(<Booth onBack={onBack} />);

    await user.click(screen.getByRole('button', { name: 'URLを入れ直す' }));

    expect(onBack).toHaveBeenCalledOnce();
    expect(createImportedScenarioAction).not.toHaveBeenCalled();
  });
});
