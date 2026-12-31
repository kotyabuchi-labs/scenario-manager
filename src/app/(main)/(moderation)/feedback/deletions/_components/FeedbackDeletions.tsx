import { useId } from 'react';
import { ArrowLeft } from '@phosphor-icons/react/ssr';

import { FeedbackDeletionCard } from './FeedbackDeletionCard';
import * as styles from './styles';

import { ModeratorOnlyBadge } from '@/app/(main)/feedback/_components/ModeratorOnlyBadge';
import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Badge } from '@/components/elements/badge';
import { LinkButton } from '@/components/elements/link-button';

import type { FeedbackDeletion } from '../interface';

type FeedbackDeletionsProps = {
  deletions: FeedbackDeletion[];
};

/** 運営が削除した投稿と理由の一覧。 */
export const FeedbackDeletions = ({ deletions }: FeedbackDeletionsProps) => {
  const headingId = useId();

  return (
    <div className={styles.shell}>
      <BrowsePanel layout="list" aria-labelledby={headingId}>
        <div className={styles.content}>
          <div>
            <LinkButton
              href="/feedback"
              variant="ghost"
              status="secondary"
              size="sm"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              一覧に戻る
            </LinkButton>
          </div>
          <BrowsePanelHeader
            id={headingId}
            level="h1"
            layout="list"
            title="削除の記録"
            titleAddon={
              <>
                <Badge size="sm" variant="muted">
                  {deletions.length}
                  <span className={styles.srOnly}>件</span>
                </Badge>
                <ModeratorOnlyBadge />
              </>
            }
          />
          {deletions.length === 0 ? (
            <p className={styles.empty}>削除の記録はありません</p>
          ) : (
            <ul className={styles.list}>
              {deletions.map((deletion) => (
                <li key={deletion.deletionId}>
                  <FeedbackDeletionCard deletion={deletion} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </BrowsePanel>
    </div>
  );
};
