import { ArrowRight, BookOpen } from '@phosphor-icons/react/ssr';

import { AboutFeatureCard } from './AboutFeatureCard';
import {
  ABOUT_FEATURES,
  ABOUT_FEEDBACK,
  ABOUT_INTRO,
  ABOUT_POLICIES,
  ABOUT_RIGHTS_NOTE,
  ABOUT_SECTIONS,
  ABOUT_TOC,
} from './content';
import * as styles from './styles';

import { SectionToc } from '@/components/blocks/SectionToc';
import { LinkButton } from '@/components/elements/link-button';
import * as documentPage from '@/styles/documentPage';

type AboutContentProps = {
  years: string;
};

export const AboutContent = ({ years }: AboutContentProps) => {
  const { features, contact, policies, copyright } = ABOUT_SECTIONS;

  return (
    <div className={documentPage.document_panel}>
      <div className={styles.about_frame}>
        <article className={styles.about_article}>
          <header className={documentPage.document_header}>
            <span className={styles.about_logo} aria-hidden="true">
              <BookOpen />
            </span>
            <h1 className={documentPage.document_title}>シナプレ管理くん</h1>
            <p className={documentPage.document_intro}>{ABOUT_INTRO}</p>
          </header>

          <section
            id={features.id}
            aria-labelledby={`${features.id}-title`}
            className={documentPage.document_section}
          >
            <h2
              id={`${features.id}-title`}
              className={documentPage.document_sectionTitle}
            >
              {features.label}
            </h2>
            <ul className={styles.about_featureList}>
              {ABOUT_FEATURES.map((feature) => (
                <li key={feature.href}>
                  <AboutFeatureCard feature={feature} />
                </li>
              ))}
            </ul>
          </section>

          <section
            id={contact.id}
            aria-labelledby={`${contact.id}-title`}
            className={documentPage.document_section}
          >
            <h2
              id={`${contact.id}-title`}
              className={documentPage.document_sectionTitle}
            >
              {contact.label}
            </h2>
            <div className={styles.about_contact}>
              <p>{ABOUT_FEEDBACK}</p>
              <LinkButton
                href="/feedback"
                variant="subtle"
                status="secondary"
                size="sm"
              >
                フィードバックを見る
              </LinkButton>
            </div>
          </section>

          <section
            id={policies.id}
            aria-labelledby={`${policies.id}-title`}
            className={documentPage.document_section}
          >
            <h2
              id={`${policies.id}-title`}
              className={documentPage.document_sectionTitle}
            >
              {policies.label}
            </h2>
            <div className={styles.about_contact}>
              <p>{ABOUT_POLICIES}</p>
              <div className={styles.about_policyLinks}>
                <LinkButton
                  href="/terms"
                  variant="subtle"
                  status="secondary"
                  size="sm"
                >
                  利用規約を見る
                </LinkButton>
                <LinkButton
                  href="/privacy"
                  variant="subtle"
                  status="secondary"
                  size="sm"
                >
                  プライバシーポリシーを見る
                </LinkButton>
              </div>
            </div>
          </section>

          <section
            id={copyright.id}
            aria-labelledby={`${copyright.id}-title`}
            className={documentPage.document_section}
          >
            <h2
              id={`${copyright.id}-title`}
              className={documentPage.document_sectionTitle}
            >
              {copyright.label}
            </h2>
            <div className={styles.about_copyright}>
              <p>© {years} シナプレ管理くん. All rights reserved.</p>
              <p className={styles.about_rightsNote}>{ABOUT_RIGHTS_NOTE}</p>
            </div>
          </section>

          <div>
            <LinkButton href="/scenarios" size="lg">
              シナリオを探す
              <ArrowRight aria-hidden="true" />
            </LinkButton>
          </div>
        </article>

        <aside className={styles.about_toc}>
          <SectionToc sections={ABOUT_TOC} appearance="rows" />
        </aside>
      </div>
    </div>
  );
};
