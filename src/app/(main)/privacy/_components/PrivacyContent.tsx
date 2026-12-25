import {
  PRIVACY_CONTACT,
  PRIVACY_ENACTED_ON,
  PRIVACY_INTRO,
  PRIVACY_SECTIONS,
} from './content';
import { PrivacySection } from './PrivacySection';
import * as styles from './styles';

import * as documentPage from '@/styles/documentPage';

export const PrivacyContent = () => (
  <div className={documentPage.document_panel}>
    <article className={styles.privacy_article}>
      <header className={documentPage.document_header}>
        <h1 className={documentPage.document_title}>プライバシーポリシー</h1>
        <p className={documentPage.document_intro}>{PRIVACY_INTRO}</p>
        <p className={styles.privacy_enactedOn}>制定日：{PRIVACY_ENACTED_ON}</p>
      </header>

      <PrivacySection section={PRIVACY_SECTIONS.collected} />
      <PrivacySection section={PRIVACY_SECTIONS.purpose} />
      <PrivacySection section={PRIVACY_SECTIONS.visibility} />
      <PrivacySection section={PRIVACY_SECTIONS.provision} />
      <PrivacySection section={PRIVACY_SECTIONS.services} />
      <PrivacySection section={PRIVACY_SECTIONS.browser} />
      <PrivacySection section={PRIVACY_SECTIONS.retention} />
      <PrivacySection section={PRIVACY_SECTIONS.security} />
      <PrivacySection section={PRIVACY_SECTIONS.rights} />
      <PrivacySection section={PRIVACY_SECTIONS.changes} />

      <section
        id={PRIVACY_CONTACT.id}
        aria-labelledby={`${PRIVACY_CONTACT.id}-title`}
        className={documentPage.document_section}
      >
        <h2
          id={`${PRIVACY_CONTACT.id}-title`}
          className={documentPage.document_sectionTitle}
        >
          {PRIVACY_CONTACT.title}
        </h2>
        <p className={styles.privacy_text}>{PRIVACY_CONTACT.lead}</p>
        <a href="mailto:kotyabuchi@gmail.com" className={styles.privacy_mail}>
          kotyabuchi@gmail.com
        </a>
      </section>
    </article>
  </div>
);
