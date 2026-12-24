import { screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

/**
 * DM通知の確認が開いて、質問にフォーカスが移るまで待つ。
 * 移る前に操作すると、押したボタンからフォーカスを奪われる。
 */
export const waitForDiscordDmQuestionFocus = () =>
  waitFor(() =>
    expect(
      screen.getByRole('heading', {
        name: 'DiscordのDMで通知を受け取りますか？',
      }),
    ).toHaveFocus(),
  );
