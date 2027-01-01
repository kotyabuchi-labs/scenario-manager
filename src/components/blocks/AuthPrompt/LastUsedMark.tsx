import * as styles from './styles';

type LastUsedMarkProps = { id: string };

/** 前に使ったログイン方法の札。ボタンの名前に混ざらないよう隠し、id で説明として結び付ける */
export const LastUsedMark = ({ id }: LastUsedMarkProps) => (
  <span id={id} aria-hidden="true" className={styles.lastUsedMark}>
    前回
  </span>
);
