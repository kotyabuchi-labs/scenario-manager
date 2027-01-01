import { screen, within } from '@testing-library/react';

import type { UserEvent } from '@testing-library/user-event';

/** ログインの案内を×で閉じる。下に開いているダイアログにも×があるので、案内の中から探す */
export const closeLoginPrompt = async (user: UserEvent) => {
  const prompt = await screen.findByRole('dialog', {
    name: 'ログイン / 新規登録',
  });
  await user.click(within(prompt).getByRole('button', { name: '閉じる' }));
};
