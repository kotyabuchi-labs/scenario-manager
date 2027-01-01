import { isNil } from 'ramda';

import { PolicySection } from './PolicySection';
import * as styles from './styles';

import * as documentPage from '@/styles/documentPage';

import type { PolicySectionContent } from './PolicySection';

type PolicyDocumentProps = {
  title: string;
  intro: string;
  /** 制定日（例: 2026年12月25日） */
  enactedOn: string;
  /** 最後に改定した日。改定していなければ渡さない */
  revisedOn?: string;
  sections: readonly PolicySectionContent[];
  /** お問い合わせ窓口の節の初めの文。宛先はどの文書でも同じ */
  contactLead: string;
};

const CONTACT_ID = 'sec-contact';

/** 利用者への約束を示す文書（プライバシーポリシー・利用規約）の本文 */
export const PolicyDocument = ({
  title,
  intro,
  enactedOn,
  revisedOn,
  sections,
  contactLead,
}: PolicyDocumentProps) => (
  <div className={documentPage.document_panel}>
    <article className={styles.policy_article}>
      <header className={documentPage.document_header}>
        <h1 className={documentPage.document_title}>{title}</h1>
        <p className={documentPage.document_intro}>{intro}</p>
        <div className={styles.policy_dates}>
          <p>制定日：{enactedOn}</p>
          {isNil(revisedOn) ? null : <p>改定日：{revisedOn}</p>}
        </div>
      </header>

      {sections.map((section) => (
        <PolicySection key={section.id} section={section} />
      ))}

      <section
        id={CONTACT_ID}
        aria-labelledby={`${CONTACT_ID}-title`}
        className={documentPage.document_section}
      >
        <h2
          id={`${CONTACT_ID}-title`}
          className={documentPage.document_sectionTitle}
        >
          お問い合わせ窓口
        </h2>
        <p className={styles.policy_text}>{contactLead}</p>
        <a href="mailto:kotyabuchi@gmail.com" className={styles.policy_mail}>
          kotyabuchi@gmail.com
        </a>
      </section>
    </article>
  </div>
);

export type { PolicyDocumentProps };
