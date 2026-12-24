import { isNil } from 'ramda';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { getFeedbackElementKindLabel } from '@/lib/feedbackElement';

type ElementSummaryProps = {
  label: string | null;
  kind: string;
  id?: string;
  /** 長い文言を省略せずに、折り返して全部見せる */
  isWrapped?: boolean;
};

/** 画面の要素の、文言（あれば）と種類 */
export const ElementSummary = ({
  label,
  kind,
  id,
  isWrapped = false,
}: ElementSummaryProps) => (
  <span id={id} className={styles.elementSummary}>
    {isNil(label) ? null : (
      <strong className={styles.elementLabel({ isWrapped })}>{label}</strong>
    )}
    <Badge size="sm" variant="muted">
      {getFeedbackElementKindLabel(kind)}
    </Badge>
  </span>
);
