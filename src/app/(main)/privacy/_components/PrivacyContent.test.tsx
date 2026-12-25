import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PrivacyContent } from './PrivacyContent';

const getSection = (name: string) =>
  within(screen.getByRole('region', { name }));

describe('PrivacyContent', () => {
  it(
    '11の節を決まった順に表示する',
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
        '取得する情報',
        '利用目的',
        '他の利用者に表示される情報',
        '第三者への提供',
        '外部サービスの利用と外国における取扱い',
        'Cookie等の利用',
        '保存期間',
        '安全管理措置',
        '開示、訂正、削除等のご請求',
        '本ポリシーの変更',
        'お問い合わせ窓口',
      ]);
    },
  );

  it(
    'メールアドレスを受け取ることと、使っていないことを表示する',
    { meta: { criteria: ['privacy.content.email-unused'] } },
    () => {
      render(<PrivacyContent />);

      const collected = getSection('取得する情報');
      expect(
        collected.getByText(/Discordから提供を受ける情報.*メールアドレス/),
      ).toBeVisible();
      expect(
        collected.getByText(
          /メールアドレスは.*本サービスの機能では利用していません/,
        ),
      ).toBeVisible();
    },
  );

  it(
    'アカウントの削除の求め方と、退会したあとに残るものを表示する',
    { meta: { criteria: ['privacy.content.withdrawal'] } },
    () => {
      render(<PrivacyContent />);

      const rights = getSection('開示、訂正、削除等のご請求');
      expect(
        rights.getByText(/アカウントの削除.*お問い合わせ窓口/),
      ).toBeVisible();
      expect(
        rights.getByText(
          /レビューおよびフィードバックは.*「退会した利用者」に変更/,
        ),
      ).toBeVisible();
    },
  );

  it(
    '問い合わせ先のメールアドレスを、メールを書き始められるリンクで表示する',
    { meta: { criteria: ['privacy.content.contact-mail'] } },
    () => {
      render(<PrivacyContent />);

      const link = getSection('お問い合わせ窓口').getByRole('link');
      expect(link).toHaveTextContent(/^[^@\s]+@[^@\s]+\.[^@\s]+$/);
      expect(link).toHaveAttribute('href', `mailto:${link.textContent}`);
    },
  );
});
