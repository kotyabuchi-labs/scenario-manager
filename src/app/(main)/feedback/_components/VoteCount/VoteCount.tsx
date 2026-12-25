import * as styles from './styles';

type VoteCountProps = {
  count: number;
  size?: 'default' | 'large';
};

/** 投票ボタンの代わりに出す、押せない票数。 */
export const VoteCount = ({ count, size = 'default' }: VoteCountProps) => (
  <p className={styles.voteCount({ size })}>
    <strong>{count}</strong>
    <span className={styles.voteCount_unit}>票</span>
  </p>
);
