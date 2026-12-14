import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { getMissingChoices } from '../importReview';
import { ImportSubmitBar } from './ImportSubmitBar';

import { HandoutTypes } from '@/db/enum';

const missingChoices = getMissingChoices({});
const completeChoices = getMissingChoices({
  scenarioSystemId: 'cthulhu',
  handoutType: HandoutTypes.NONE.value,
});

describe('ImportSubmitBar', () => {
  it('送信を試す前は未選択の項目を案内する', () => {
    render(
      <ImportSubmitBar
        missingChoices={missingChoices}
        isSubmitted={false}
        isSubmitting={false}
        onBack={vi.fn()}
      />,
    );
    const submit = screen.getByRole('button', { name: 'この内容で登録' });

    expect(submit).toHaveAttribute('aria-disabled', 'true');
    expect(submit).not.toBeDisabled();
    expect(submit).toHaveAccessibleDescription(
      'ゲームシステムとハンドアウト形式を選んでください',
    );
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('送信を試すと空だったライブ領域に警告を入れ、ボタンの説明を保つ', () => {
    const props = { missingChoices, isSubmitting: false, onBack: vi.fn() };
    const { rerender } = render(
      <ImportSubmitBar {...props} isSubmitted={false} />,
    );
    const announcement = screen.getByRole('status');
    const submit = screen.getByRole('button', { name: 'この内容で登録' });
    const message = 'ゲームシステムとハンドアウト形式を選んでください';
    const note = screen.getByText(message);

    expect(announcement).toBeEmptyDOMElement();
    expect(submit).toHaveAttribute('aria-describedby', note.id);

    rerender(<ImportSubmitBar {...props} isSubmitted />);

    expect(screen.getByRole('status')).toBe(announcement);
    expect(announcement).toHaveTextContent(`登録できません。${message}`);
    expect(screen.getByText(message)).toBe(note);
    expect(submit).toHaveAttribute('aria-describedby', note.id);
    expect(submit).toHaveAccessibleDescription(message);
  });

  it('必須項目を選択すると登録できる', () => {
    render(
      <ImportSubmitBar
        missingChoices={completeChoices}
        isSubmitted
        isSubmitting={false}
        onBack={vi.fn()}
      />,
    );
    const submit = screen.getByRole('button', { name: 'この内容で登録' });

    expect(submit).not.toHaveAttribute('aria-disabled');
    expect(submit).toBeEnabled();
    expect(submit).toHaveAccessibleDescription(
      '登録するとシナリオ一覧に並びます',
    );
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('送信中は登録中と表示し、登録とURLの入れ直しを無効にする', () => {
    render(
      <ImportSubmitBar
        missingChoices={completeChoices}
        isSubmitted
        isSubmitting
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /登録中.../ })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'URLを入れ直す' }),
    ).toBeDisabled();
  });

  it('URLを入れ直すとonBackが呼ばれる', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    render(
      <ImportSubmitBar
        missingChoices={missingChoices}
        isSubmitted={false}
        isSubmitting={false}
        onBack={onBack}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'URLを入れ直す' }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
