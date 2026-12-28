import { useId } from 'react';
import { CaretRight } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import * as styles from './styles';

import type { ABOUT_FEATURES } from './content';

type AboutFeatureCardProps = {
  feature: (typeof ABOUT_FEATURES)[number];
};

export const AboutFeatureCard = ({
  feature: { href, icon: Icon, text, title },
}: AboutFeatureCardProps) => {
  const id = useId();

  return (
    <Link
      href={href}
      className={styles.featureCard_link}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
    >
      <span className={styles.featureCard_icon} aria-hidden="true">
        <Icon />
      </span>
      <span className={styles.featureCard_copy}>
        <strong id={`${id}-title`} className={styles.featureCard_title}>
          {title}
        </strong>
        <span id={`${id}-description`} className={styles.featureCard_text}>
          {text}
        </span>
      </span>
      <span className={styles.featureCard_arrow} aria-hidden="true">
        <CaretRight />
      </span>
    </Link>
  );
};
