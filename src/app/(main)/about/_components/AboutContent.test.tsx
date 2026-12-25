import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AboutContent } from './AboutContent';

describe('AboutContent', () => {
  it('サービス名と4つのセクションの見出しを順に表示する', () => {
    render(<AboutContent years="2026" />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'シナプレ管理くん' }),
    ).toBeVisible();
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual([
      'できること',
      'ご意見・不具合の報告',
      '利用規約とプライバシー',
      '権利表記',
    ]);
  });

  it('4つの機能カードから対応する画面へ移動できる', () => {
    render(<AboutContent years="2026" />);

    const features = within(screen.getByRole('region', { name: 'できること' }));
    expect(features.getAllByRole('listitem')).toHaveLength(4);
    expect(features.getAllByRole('link')).toHaveLength(4);
    for (const [name, href] of [
      ['シナリオを探す', '/scenarios'],
      ['セッションを募集する', '/recruitments'],
      ['日程を合わせる', '/sessions'],
      ['遊んだ記録を残す', '/sessions/history'],
    ] as const) {
      expect(features.getByRole('link', { name })).toHaveAttribute(
        'href',
        href,
      );
    }
  });

  it('フィードバックと末尾のシナリオ検索のリンクを表示する', () => {
    render(<AboutContent years="2026" />);

    expect(
      screen.getByRole('link', { name: 'フィードバックを見る' }),
    ).toHaveAttribute('href', '/feedback');
    const scenarioLinks = screen.getAllByRole('link', {
      name: 'シナリオを探す',
    });
    expect(scenarioLinks).toHaveLength(2);
    expect(scenarioLinks.at(-1)).toHaveAttribute('href', '/scenarios');
  });

  it(
    '「プライバシーポリシーを見る」からプライバシーポリシーへ移動できる',
    { meta: { criteria: ['privacy.entry.about'] } },
    () => {
      render(<AboutContent years="2026" />);

      expect(
        screen.getByRole('link', { name: 'プライバシーポリシーを見る' }),
      ).toHaveAttribute('href', '/privacy');
    },
  );

  it(
    '「利用規約を見る」から利用規約へ移動できる',
    { meta: { criteria: ['terms.entry.about'] } },
    () => {
      render(<AboutContent years="2026" />);

      expect(
        screen.getByRole('link', { name: '利用規約を見る' }),
      ).toHaveAttribute('href', '/terms');
    },
  );

  it.each([
    '2026',
    '2026-2027',
  ])('権利表記に渡された年 %s を表示する', (years) => {
    render(<AboutContent years={years} />);

    expect(
      screen.getByText(`© ${years} シナプレ管理くん. All rights reserved.`),
    ).toBeVisible();
  });

  it('目次に4つのセクションへのリンクを表示する', () => {
    render(<AboutContent years="2026" />);

    const toc = within(screen.getByRole('navigation', { name: '目次' }));
    expect(toc.getAllByRole('link')).toHaveLength(4);
    for (const [name, id] of [
      ['できること', 'sec-what'],
      ['ご意見・不具合の報告', 'sec-contact'],
      ['利用規約とプライバシー', 'sec-policies'],
      ['権利表記', 'sec-copyright'],
    ] as const) {
      expect(toc.getByRole('link', { name })).toHaveAttribute('href', `#${id}`);
      expect(screen.getByRole('region', { name })).toHaveAttribute('id', id);
    }
  });
});
