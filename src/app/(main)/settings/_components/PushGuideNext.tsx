import { CaretRight } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

/** 前の項目から次の項目へ進むことを示す矢印。 */
export const PushGuideNext = () => (
  <CaretRight aria-hidden className={styles.pushGuide_next} />
);
