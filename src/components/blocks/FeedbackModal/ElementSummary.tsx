import { isNil } from 'ramda';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { FeedbackElementKinds } from '@/lib/feedbackElement';

import type { FeedbackElement } from './schema';

type ElementSummaryProps = Pick<FeedbackElement, 'label' | 'kind'> & {
  id?: string;
};

/** 画面の要素の、文言（あれば）と種類 */
export const ElementSummary = ({ label, kind, id }: ElementSummaryProps) => (
  <span id={id} className={styles.elementSummary}>
    {isNil(label) ? null : (
      <strong className={styles.elementLabel}>{label}</strong>
    )}
    <Badge size="sm" variant="muted">
      {FeedbackElementKinds[kind].label}
    </Badge>
  </span>
);
