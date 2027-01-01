import { ArrowLeft, Clock } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { ModeratorOnlyBadge } from '@/app/(main)/feedback/_components/ModeratorOnlyBadge';
import { BrowsePanelHeader } from '@/components/blocks/BrowsePanel';
import { Badge } from '@/components/elements/badge';
import { LinkButton } from '@/components/elements/link-button';

type DeletionLogHeaderProps = {
  headingId?: string;
  /** 読み込み中と取得できなかったときは渡さない */
  count?: number;
};

/** 削除の記録の見出し。読み込み中や取得できなかったときも、同じものを出す。 */
export const DeletionLogHeader = ({
  headingId,
  count,
}: DeletionLogHeaderProps) => (
  <>
    <div>
      <LinkButton href="/feedback" variant="ghost" status="secondary" size="sm">
        <ArrowLeft size={16} aria-hidden="true" />
        一覧に戻る
      </LinkButton>
    </div>
    <BrowsePanelHeader
      {...(isNil(headingId) ? {} : { id: headingId })}
      level="h1"
      layout="list"
      title={<span className={styles.header_title}>削除の記録</span>}
      titleAddon={
        <span className={styles.header_badges}>
          {isNil(count) ? null : (
            <Badge size="sm" variant="muted">
              {count}
              <span className={styles.srOnly}>件</span>
            </Badge>
          )}
          <ModeratorOnlyBadge />
          <Badge size="xs" icon={<Clock size={12} aria-hidden="true" />}>
            1年間保存
          </Badge>
        </span>
      }
    />
  </>
);
