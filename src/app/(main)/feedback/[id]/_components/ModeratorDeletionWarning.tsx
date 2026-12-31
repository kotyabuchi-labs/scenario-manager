import { LockSimple, Trash } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';

/** 運営が削除したときに、消えるものと、運営だけに残るもの。 */
export const ModeratorDeletionWarning = () => (
  <dl className={styles.deletionWarning}>
    <div>
      <dt>
        <Badge size="xs" icon={<Trash size={12} aria-hidden="true" />}>
          消える
        </Badge>
      </dt>
      <dd>投票・コメント・スクリーンショット</dd>
    </div>
    <div>
      <dt>
        <Badge size="xs" icon={<LockSimple size={12} aria-hidden="true" />}>
          運営だけに1年間残る
        </Badge>
      </dt>
      <dd>タイトル・詳細・投稿者・削除の理由</dd>
    </div>
  </dl>
);
