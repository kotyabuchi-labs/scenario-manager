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
    'どちらのログインでもメールアドレスを受け取ることと、その使い道を表示する',
    { meta: { criteria: ['privacy.content.email-use'] } },
    () => {
      render(<PrivacyContent />);

      const collected = getSection('取得する情報');
      expect(
        collected.getByText(
          /Discordから提供を受ける情報.*メールアドレスは、複数のログイン方法を同じ利用者のものとして扱うため、およびご請求の際にご本人であることを確認するためにのみ利用します/,
        ),
      ).toBeVisible();
      expect(
        collected.getByText(
          /Googleから提供を受ける情報.*メールアドレスは、複数のログイン方法を同じ利用者のものとして扱うため、ご本人に連携中のアカウントを表示するため、およびご請求の際にご本人であることを確認するためにのみ利用します/,
        ),
      ).toBeVisible();
    },
  );

  it(
    'Googleから氏名と画像を受け取るが、使っていないことを表示する',
    { meta: { criteria: ['privacy.content.google-profile-unused'] } },
    () => {
      render(<PrivacyContent />);

      expect(
        getSection('取得する情報').getByText(
          /氏名およびプロフィール画像は.*本サービスの機能では利用していません/,
        ),
      ).toBeVisible();
    },
  );

  it(
    'ログインに使うGoogleの会社名と国を表示する',
    { meta: { criteria: ['privacy.content.google-service'] } },
    () => {
      render(<PrivacyContent />);

      expect(
        getSection('外部サービスの利用と外国における取扱い').getByText(
          /Google（Google LLC、アメリカ合衆国）：ログイン/,
        ),
      ).toBeVisible();
    },
  );

  it(
    'アカウントの削除の方法と、削除するもの・名前を変えて残すものを表示する',
    { meta: { criteria: ['privacy.content.withdrawal-self'] } },
    () => {
      render(<PrivacyContent />);

      const rights = getSection('開示、訂正、削除等のご請求');
      expect(
        rights.getByText(
          /アカウントの削除（退会）は、アプリ設定の画面で.*取り消すことはできません.*操作できない方は.*お問い合わせ窓口/,
        ),
      ).toBeVisible();
      expect(
        rights.getByText(
          /削除した場合、プロフィール、ログインの情報.*キャラクターシートなどのURLを削除します/,
        ),
      ).toBeVisible();
      expect(
        rights.getByText(
          /レビュー、フィードバック.*シナリオと動画.*セッションの記録は.*「退会した利用者」に変更.*引き続き掲載または保存します/,
        ),
      ).toBeVisible();
    },
  );

  it('運営者が削除したフィードバックを残す期間と、改定日を表示する', () => {
    render(<PrivacyContent />);

    expect(
      getSection('保存期間').getByText(
        /運営者が削除したフィードバックの内容および削除の理由.*1年間/,
      ),
    ).toBeVisible();
    expect(screen.getByText('制定日：2026年12月25日')).toBeVisible();
    expect(screen.getByText('改定日：2027年1月3日')).toBeVisible();
  });

  it('プッシュ通知のために集める情報・渡す先・残す期間を表示する', () => {
    render(<PrivacyContent />);

    expect(
      getSection('取得する情報').getByText(/通知の送信先のURL/),
    ).toBeVisible();
    expect(
      getSection('外部サービスの利用と外国における取扱い').getByText(
        /ブラウザーの提供元.*暗号化して送信/,
      ),
    ).toBeVisible();
    expect(
      getSection('保存期間').getByText(/プッシュ通知の送信の記録.*7日間/),
    ).toBeVisible();
  });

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
