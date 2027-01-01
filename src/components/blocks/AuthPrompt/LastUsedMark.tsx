import * as styles from './styles';

import { Pill } from '@/components/elements/Pill';

type LastUsedMarkProps = { id: string };

/** 前に使ったログイン方法の札。ボタンの名前に混ざらないよう隠し、id で説明として結び付ける */
export const LastUsedMark = ({ id }: LastUsedMarkProps) => (
  <span id={id} aria-hidden="true" className={styles.lastUsedMark}>
    <Pill tone="card" size="xs">
      前回
    </Pill>
  </span>
);
