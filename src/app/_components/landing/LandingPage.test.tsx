import { composeStories } from '@storybook/react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import * as stories from './LandingPage.stories';

vi.mock(
  '@/lib/supabase/client',
  () => import('@/lib/supabase/__mocks__/client'),
);
vi.mock('../../(main)/_components/MainLayoutContent/AuthPopupListener', () => ({
  AuthPopupListener: () => null,
}));

const { Guest, LoggedIn } = composeStories(stories);

describe('LandingPage', () => {
  it('未ログイン時は「ログイン」と「はじめる」から、ログインの案内を開ける', async () => {
    const user = userEvent.setup();
    render(<Guest />);

    const loginButtons = [
      screen.getByRole('button', { name: 'ログイン' }),
      ...screen.getAllByRole('button', { name: 'はじめる' }),
    ];
    expect(loginButtons).toHaveLength(3);
    expect(screen.queryAllByRole('link', { name: 'ホームへ' })).toHaveLength(0);
    expect(
      screen.getByText('シナリオの検索と閲覧はログインなしで使えます'),
    ).toBeVisible();

    for (const button of loginButtons) {
      expect(button).toBeVisible();
      await user.click(button);
      const prompt = await screen.findByRole('dialog', {
        name: 'ログイン / 新規登録',
      });
      await user.click(within(prompt).getByRole('button', { name: '閉じる' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });

  it('ログイン中は各ログイン操作がホームへのリンクに替わる', () => {
    render(<LoggedIn />);

    const homeLinks = screen.getAllByRole('link', { name: 'ホームへ' });
    expect(homeLinks).toHaveLength(3);
    for (const link of homeLinks) {
      expect(link).toBeVisible();
      expect(link).toHaveAttribute('href', '/home');
    }
    expect(
      screen.queryAllByRole('button', { name: /^(ログイン|はじめる)$/ }),
    ).toHaveLength(0);
    expect(
      screen.queryByText('シナリオの検索と閲覧はログインなしで使えます'),
    ).not.toBeInTheDocument();
  });

  it('ヒーローの見出しを改行付きのh1で1つだけ表示する', () => {
    render(<Guest />);

    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveAccessibleName(/^TRPGセッションを\s*もっと快適に$/);
    expect(heading.querySelector('br')).toBeInTheDocument();
  });

  it('選んだ機能のボタンと表示例の見出しを切り替える', async () => {
    const user = userEvent.setup();
    render(<Guest />);

    const features = within(screen.getByRole('group', { name: '機能を選ぶ' }));
    const search = features.getByRole('button', { name: 'シナリオ検索' });
    const sessions = features.getByRole('button', { name: 'セッション管理' });
    expect(features.getAllByRole('button')).toHaveLength(4);
    expect(features.getAllByRole('button', { pressed: false })).toHaveLength(3);
    expect(search).toHaveAttribute('aria-pressed', 'true');

    expect(
      screen.getByRole('heading', {
        name: 'クトゥルフ神話TRPG ・ 2〜3人 ・ 5時間以内',
      }),
    ).toBeVisible();

    await user.click(sessions);

    expect(sessions).toHaveAttribute('aria-pressed', 'true');
    expect(search).toHaveAttribute('aria-pressed', 'false');
    expect(
      screen.queryByRole('heading', {
        name: 'クトゥルフ神話TRPG ・ 2〜3人 ・ 5時間以内',
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '募集から日程の確定まで' }),
    ).toBeVisible();
  });

  it('フッターからサービスについて・権利表記・フィードバックへ移動できる', () => {
    render(<Guest />);

    const footer = within(screen.getByRole('contentinfo'));
    for (const [name, href] of [
      ['サービスについて', '/about'],
      ['権利表記', '/about#sec-copyright'],
      ['フィードバック', '/feedback'],
    ] as const) {
      expect(footer.getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });

  it(
    'フッターの「プライバシーポリシー」からプライバシーポリシーへ移動できる',
    { meta: { criteria: ['privacy.entry.landing-footer'] } },
    () => {
      render(<Guest />);

      expect(
        within(screen.getByRole('contentinfo')).getByRole('link', {
          name: 'プライバシーポリシー',
        }),
      ).toHaveAttribute('href', '/privacy');
    },
  );

  it(
    'フッターの「利用規約」から利用規約へ移動できる',
    { meta: { criteria: ['terms.entry.landing-footer'] } },
    () => {
      render(<Guest />);

      expect(
        within(screen.getByRole('contentinfo')).getByRole('link', {
          name: '利用規約',
        }),
      ).toHaveAttribute('href', '/terms');
    },
  );

  it('上部ナビから関連する画面と主な機能へ移動できる', () => {
    render(<Guest />);

    const header = within(screen.getByRole('banner'));
    const nav = within(header.getByRole('navigation', { name: 'サイト内' }));
    for (const [name, href] of [
      ['シナリオを探す', '/scenarios'],
      ['募集を見る', '/recruitments'],
      ['できること', '#features'],
      ['サービスについて', '/about'],
    ] as const) {
      expect(nav.getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });

  it('ヒーローの画面イメージは読み上げ対象から外す', () => {
    render(<Guest />);

    const countdown = screen.getByText('次のセッションまで');
    expect(countdown.closest('[aria-hidden="true"]')).toBeInTheDocument();
  });
});
