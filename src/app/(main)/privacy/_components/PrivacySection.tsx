import * as styles from './styles';

import * as documentPage from '@/styles/documentPage';

import type { PRIVACY_SECTIONS } from './content';

type PrivacySectionProps = {
  section: (typeof PRIVACY_SECTIONS)[keyof typeof PRIVACY_SECTIONS];
};

/** 見出し・初めの文・箇条書きからなる、ポリシーの1節 */
export const PrivacySection = ({
  section: { id, title, lead, items },
}: PrivacySectionProps) => (
  <section
    id={id}
    aria-labelledby={`${id}-title`}
    className={documentPage.document_section}
  >
    <h2 id={`${id}-title`} className={documentPage.document_sectionTitle}>
      {title}
    </h2>
    <p className={styles.privacy_text}>{lead}</p>
    <ul className={styles.privacy_list}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  </section>
);
