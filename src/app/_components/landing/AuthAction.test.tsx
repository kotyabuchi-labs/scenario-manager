import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthAction } from './AuthAction';

const viewer = vi.hoisted(() => ({ isAuthenticated: false, isNewUser: false }));

vi.mock('@/context', () => ({ useAuth: () => viewer }));
vi.mock('@/components/blocks/AuthPrompt', () => ({ useAuthPrompt: vi.fn() }));

describe('AuthAction', () => {
  beforeEach(() => {
    viewer.isAuthenticated = false;
    viewer.isNewUser = false;
  });

  it('未ログインなら、ログインのボタンを出す', () => {
    render(<AuthAction isAuthenticated={false} label="はじめる" size="lg" />);

    expect(screen.getByRole('button', { name: 'はじめる' })).toBeVisible();
  });

  it.each([
    'isAuthenticated',
    'isNewUser',
  ] as const)('開いたあとにほかのタブでログインしたら（%s）、ホームへのリンクに替わる', (state) => {
    viewer[state] = true;
    render(<AuthAction isAuthenticated={false} label="はじめる" size="lg" />);

    expect(screen.getByRole('link', { name: 'ホームへ' })).toHaveAttribute(
      'href',
      '/home',
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});
