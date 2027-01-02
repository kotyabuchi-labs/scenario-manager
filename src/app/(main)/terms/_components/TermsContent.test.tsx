import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TermsContent } from './TermsContent';

const getSection = (name: string) =>
  within(screen.getByRole('region', { name }));

describe('TermsContent', () => {
  it(
    '15の節を決まった順に表示する',
    { meta: { criteria: ['terms.content.sections'] } },
    () => {
      render(<TermsContent />);

      expect(
        screen.getByRole('heading', { level: 1, name: '利用規約' }),
      ).toBeVisible();
      expect(
        screen
          .getAllByRole('heading', { level: 2 })
          .map((heading) => heading.textContent),
      ).toEqual([
        '本規約への同意',
        '利用資格およびアカウント',
        '本サービスの内容および料金',
        'Discord Botの利用',
        '登録情報の取扱い',
        '禁止事項',
        '権利侵害のお申し出',
        '利用者間のやり取り',
        '登録情報の削除および利用の制限',
        '本サービスの変更、停止および終了',
        '退会',
        '保証および責任の範囲',
        '本規約の変更',
        '準拠法および管轄',
        'お問い合わせ窓口',
      ]);
    },
  );

  it(
    '13歳未満は利用できないことと、未成年者に保護者の同意が要ることを表示する',
    { meta: { criteria: ['terms.content.age'] } },
    () => {
      render(<TermsContent />);

      const eligibility = getSection('利用資格およびアカウント');
      expect(
        eligibility.getByText(/13歳未満の方は、本サービスを利用できません/),
      ).toBeVisible();
      expect(
        eligibility.getByText(/未成年の方は.*法定代理人の同意を得た/),
      ).toBeVisible();
    },
  );

  it(
    'DiscordとGoogleのどちらのアカウントでもログインできることを表示する',
    { meta: { criteria: ['terms.content.login-accounts'] } },
    () => {
      render(<TermsContent />);

      expect(
        getSection('利用資格およびアカウント').getByText(
          /DiscordまたはGoogleのアカウントでログインし、利用登録を行う/,
        ),
      ).toBeVisible();
    },
  );

  it('制定日と改定日を表示する', () => {
    render(<TermsContent />);

    expect(screen.getByText('制定日：2026年12月25日')).toBeVisible();
    expect(screen.getByText('改定日：2027年1月1日')).toBeVisible();
  });

  it(
    'ログイン・利用登録・シナリオの登録の手続を続けると、同意したことになると表示する',
    { meta: { criteria: ['terms.content.consent-scenes'] } },
    () => {
      render(<TermsContent />);

      expect(
        getSection('本規約への同意').getByText(
          /ログイン、利用登録またはシナリオの登録の画面で.*手続を続けることにより、本規約に同意する/,
        ),
      ).toBeVisible();
    },
  );

  it(
    '権利者の許諾なく文章や画像を登録してはならないことを表示する',
    { meta: { criteria: ['terms.content.copyright'] } },
    () => {
      render(<TermsContent />);

      expect(
        getSection('禁止事項').getByText(
          /権利者の許諾を得ずに.*文章、画像その他の著作物を登録/,
        ),
      ).toBeVisible();
    },
  );

  it(
    '掲載物の権利の持ち主と、外で使うときは自分が権利を持つ場合と法令で認められる場合を除き許諾が要ることを表示する',
    { meta: { criteria: ['terms.content.rights'] } },
    () => {
      render(<TermsContent />);

      expect(
        getSection('本サービスの内容および料金').getByText(
          /運営者または各権利者に帰属します。.*自らが権利を有する場合および法令で認められる場合を除き、権利者の許諾なく、.*本サービスの外で利用してはなりません/,
        ),
      ).toBeVisible();
    },
  );

  it(
    '権利を侵害されたと考える人が、掲載の削除を求める方法を表示する',
    { meta: { criteria: ['terms.content.takedown'] } },
    () => {
      render(<TermsContent />);

      const takedown = getSection('権利侵害のお申し出');
      expect(
        takedown.getByText(/お問い合わせ窓口に.*お申し出ください/),
      ).toBeVisible();
      expect(takedown.getByText(/掲載されているページのURL/)).toBeVisible();
    },
  );

  it(
    'セッション用のチャンネルが、お知らせから7日が経過した後に自動で削除されることを表示する',
    { meta: { criteria: ['terms.content.bot-deletion'] } },
    () => {
      render(<TermsContent />);

      expect(
        getSection('Discord Botの利用').getByText(
          /終了または中止したセッション用のチャンネルを、.*お知らせから7日が経過した後に自動で削除します/,
        ),
      ).toBeVisible();
    },
  );

  it(
    '退会をアプリ設定から行えること、取り消せないこと、終わっていないセッションの扱いを表示する',
    { meta: { criteria: ['terms.content.withdrawal'] } },
    () => {
      render(<TermsContent />);

      const withdrawal = getSection('退会');
      expect(
        withdrawal.getByText(
          /アプリ設定の画面から、いつでも退会できます。.*操作できない方は.*お問い合わせ窓口/,
        ),
      ).toBeVisible();
      expect(withdrawal.getByText(/取り消すことはできません/)).toBeVisible();
      expect(
        withdrawal.getByText(
          /ほかに主催者またはGMがいないものは、退会により中止となり.*その他のセッションについては.*参加申請を取り消します/,
        ),
      ).toBeVisible();
    },
  );

  it(
    '賠償を通常の損害と1人あたりの上限に限るのは重大な過失を除く過失だけで、故意・重大な過失と生命・身体の損害には当てはめないと表示する',
    { meta: { criteria: ['terms.content.liability'] } },
    () => {
      render(<TermsContent />);

      const liability = getSection('保証および責任の範囲');
      expect(
        liability.getByText(
          /^運営者の過失（重大な過失を除きます）による.*通常の損害.*とし、利用者1人につき合計3,000円を上限とします。$/,
        ),
      ).toBeVisible();
      expect(
        liability.getByText(
          /^運営者の故意または重大な過失により.*人の生命または身体の侵害による損害については.*上限の定めは適用しません。$/,
        ),
      ).toBeVisible();
    },
  );

  it(
    '問い合わせ先のメールアドレスを、メールを書き始められるリンクで表示する',
    { meta: { criteria: ['terms.content.contact-mail'] } },
    () => {
      render(<TermsContent />);

      const link = getSection('お問い合わせ窓口').getByRole('link');
      expect(link).toHaveTextContent(/^[^@\s]+@[^@\s]+\.[^@\s]+$/);
      expect(link).toHaveAttribute('href', `mailto:${link.textContent}`);
    },
  );
});
