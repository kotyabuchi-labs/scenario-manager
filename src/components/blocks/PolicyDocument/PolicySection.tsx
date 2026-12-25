import { isNil } from 'ramda';

import * as styles from './styles';

import * as documentPage from '@/styles/documentPage';

type PolicySectionContent = {
  id: string;
  title: string;
  lead: string;
  items?: readonly string[];
  /** 箇条書きのあとに置く、項目の全体に掛かる文 */
  closing?: string;
};

type PolicySectionProps = {
  section: PolicySectionContent;
};

/** 見出し・初めの文・箇条書き・結びの文からなる、文書の1節 */
export const PolicySection = ({
  section: { id, title, lead, items, closing },
}: PolicySectionProps) => (
  <section
    id={id}
    aria-labelledby={`${id}-title`}
    className={documentPage.document_section}
  >
    <h2 id={`${id}-title`} className={documentPage.document_sectionTitle}>
      {title}
    </h2>
    <p className={styles.policy_text}>{lead}</p>
    {isNil(items) ? null : (
      <ul className={styles.policy_list}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    )}
    {isNil(closing) ? null : <p className={styles.policy_text}>{closing}</p>}
  </section>
);

export type { PolicySectionContent };
