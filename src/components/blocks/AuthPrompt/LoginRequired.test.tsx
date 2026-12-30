import { StrictMode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { AuthPromptContext } from './authPromptContext';
import { LoginRequired } from './LoginRequired';

const message = '参加申請を管理するにはログインが必要です';

describe('LoginRequired', () => {
  it('Strict Modeでも表示時にダイアログを一度だけ開く', () => {
    const openAuthPrompt = vi.fn();

    render(
      <StrictMode>
        <AuthPromptContext value={openAuthPrompt}>
          <LoginRequired title="参加申請管理" message={message} />
        </AuthPromptContext>
      </StrictMode>,
    );

    expect(openAuthPrompt).toHaveBeenCalledExactlyOnceWith({ message });
    expect(
      screen.getByRole('heading', { level: 1, name: '参加申請管理' }),
    ).toBeVisible();
    expect(screen.getByText(message)).toBeVisible();
    expect(screen.getByRole('link', { name: 'トップへ戻る' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('画面の見出しを表示し、ボタンを押すたびにダイアログを開く', async () => {
    const openAuthPrompt = vi.fn();
    const user = userEvent.setup();

    render(
      <AuthPromptContext value={openAuthPrompt}>
        <LoginRequired title="参加申請管理" message={message} />
      </AuthPromptContext>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: '参加申請管理' }),
    ).toBeVisible();

    openAuthPrompt.mockClear();
    const button = screen.getByRole('button', { name: 'ログイン / 新規登録' });
    await user.click(button);
    await user.click(button);

    expect(openAuthPrompt.mock.calls).toEqual([[{ message }], [{ message }]]);
  });
});
