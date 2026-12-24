// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { otherUserViewModel, ownUserViewModel } from '../__mocks__/userDetail';
import { UserProfilePanel } from './UserProfilePanel';

describe('UserProfilePanel', () => {
  it('本人のプロフィールに編集リンクを表示する', () => {
    render(<UserProfilePanel {...ownUserViewModel} />);

    expect(
      screen.getByRole('heading', { name: 'しおり', level: 1 }),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'プロフィールを編集' }),
    ).toHaveAttribute('href', '/profile');
  });

  it('他人のプロフィールに編集リンクを表示せず、最終ログインが無い場合は利用開始だけを表示する', () => {
    render(<UserProfilePanel {...otherUserViewModel} lastLoginDate={null} />);

    expect(
      screen.queryByRole('link', { name: 'プロフィールを編集' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('2026年3月から利用', { exact: true }),
    ).toBeVisible();
  });

  it(
    'プロフィール画像の読み込みに失敗すると、名前を保ったまま表示名の最初の1文字を表示する',
    { meta: { criteria: ['users.profile.avatar-load-error'] } },
    () => {
      render(
        <UserProfilePanel
          {...ownUserViewModel}
          user={{
            ...ownUserViewModel.user,
            image: '/storybook/avatar-haruka.jpg',
          }}
        />,
      );

      fireEvent.error(screen.getByAltText('しおりのプロフィール画像'));

      expect(screen.getByText('し', { exact: true })).toBeVisible();
      expect(
        screen.queryByAltText('しおりのプロフィール画像'),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('img', { name: 'しおりのプロフィール画像' }),
      ).toBeVisible();
    },
  );
});
