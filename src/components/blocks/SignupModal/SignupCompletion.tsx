import { Check } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

export const SignupCompletion = () => (
  <output className={styles.completion}>
    <span className={styles.completionIcon} aria-hidden>
      <Check size={32} weight="bold" />
    </span>
    <strong className={styles.completionTitle}>登録が完了しました！</strong>
    <span>プロフィールはいつでも編集できます</span>
  </output>
);
