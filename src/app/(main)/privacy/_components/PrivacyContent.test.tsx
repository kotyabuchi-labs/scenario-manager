import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PrivacyContent } from './PrivacyContent';

const getSection = (name: string) =>
  within(screen.getByRole('region', { name }));

describe('PrivacyContent', () => {
  it(
    '9つの節を決まった順に表示する',
    { meta: { criteria: ['privacy.content.sections'] } },
    () => {
      render(<PrivacyContent />);

      expect(
        screen.getByRole('heading', { level: 1, name: 'プライバシーポリシー' }),
      ).toBeVisible();
      expect(
        screen
          .getAllByRole('heading', { level: 2 })
          .map((heading) => heading.textContent),
      ).toEqual([
        '集める情報',
        '使いみち',
        'ほかの人に見える情報',
        '利用している外部のサービス',
        'ブラウザーに保存する情報',
        '保存する期間',
        '確認・修正・削除',
        'ポリシーの変更',
        'お問い合わせ',
      ]);
    },
  );

  it(
    'メールアドレスを受け取ることと、使っていないことを表示する',
    { meta: { criteria: ['privacy.content.email-unused'] } },
    () => {
      render(<PrivacyContent />);

      const collected = getSection('集める情報');
      expect(
        collected.getByText(/Discord でログインしたとき.*メールアドレス/),
      ).toBeVisible();
      expect(
        collected.getByText(/メールアドレスは.*アプリの機能では使っていません/),
      ).toBeVisible();
    },
  );

  it(
    'アカウントの削除の求め方と、退会したあとに残るものを表示する',
    { meta: { criteria: ['privacy.content.withdrawal'] } },
    () => {
      render(<PrivacyContent />);

      const rights = getSection('確認・修正・削除');
      expect(
        rights.getByText(/アカウントの削除.*お問い合わせ先/),
      ).toBeVisible();
      expect(
        rights.getByText(
          /レビューとフィードバックは.*「退会した利用者」に変えて残します/,
        ),
      ).toBeVisible();
    },
  );

  it(
    '問い合わせ先のメールアドレスを、メールを書き始められるリンクで表示する',
    { meta: { criteria: ['privacy.content.contact-mail'] } },
    () => {
      render(<PrivacyContent />);

      const link = getSection('お問い合わせ').getByRole('link');
      expect(link).toHaveTextContent(/^[^@\s]+@[^@\s]+\.[^@\s]+$/);
      expect(link).toHaveAttribute('href', `mailto:${link.textContent}`);
    },
  );
});
