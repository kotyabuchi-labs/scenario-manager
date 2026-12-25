'use client';

import {
  ArrowSquareOut,
  GameController,
  Link as LinkIcon,
  PencilSimple,
  Trash,
} from '@phosphor-icons/react/ssr';

import { getLinkLabels } from './getLinkLabels';
import * as styles from './styles';

import { DiscordIcon } from '@/components/elements/DiscordIcon';
import { IconButton } from '@/components/elements/icon-button/icon-button';

import type { SessionLink } from '../../../interface';

type LinkItemProps = {
  link: SessionLink;
  isManager: boolean;
  onEdit: (link: SessionLink) => void;
  onRequestDelete: (link: SessionLink) => void;
  isPending: boolean;
};

/** linkType に応じたアイコンを返す */
const getLinkTypeIcon = (linkType: string) => {
  switch (linkType) {
    case 'DISCORD':
      return <DiscordIcon size={22} aria-hidden />;
    case 'CCFOLIA':
      return <GameController size={20} weight="fill" />;
    default:
      return <LinkIcon size={20} weight="bold" />;
  }
};

/** linkType を cva の linkType バリアントにマッピングする */
const getLinkTypeVariant = (
  linkType: string,
): 'discord' | 'ccfolia' | 'other' => {
  switch (linkType) {
    case 'DISCORD':
      return 'discord';
    case 'CCFOLIA':
      return 'ccfolia';
    default:
      return 'other';
  }
};

export const LinkItem = ({
  link,
  isManager,
  onEdit,
  onRequestDelete,
  isPending,
}: LinkItemProps) => {
  const { typeLabel, displayLabel } = getLinkLabels(link);
  const host = URL.canParse(link.url) ? new URL(link.url).hostname : null;

  return (
    <div className={styles.linkItem}>
      <div
        aria-hidden="true"
        className={styles.linkItem_icon({
          linkType: getLinkTypeVariant(link.linkType),
        })}
      >
        {getLinkTypeIcon(link.linkType)}
      </div>

      <div className={styles.linkItem_content}>
        <a
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.linkItem_label}
        >
          {displayLabel}
        </a>
        <p className={styles.linkItem_meta}>
          {typeLabel}
          {host && ' ・ '}
          {host}
        </p>
      </div>

      {/* マネージャーのみ: 編集・削除ボタン */}
      {isManager && (
        <div className={styles.linkItem_actions}>
          <IconButton
            type="button"
            size="xs"
            variant="ghost"
            status="secondary"
            aria-label={`${displayLabel}を編集`}
            onClick={() => onEdit(link)}
            disabled={isPending}
          >
            <PencilSimple size={16} />
          </IconButton>
          <IconButton
            type="button"
            size="xs"
            variant="ghost"
            status="secondary"
            aria-label={`${displayLabel}を削除`}
            onClick={() => onRequestDelete(link)}
            disabled={isPending}
          >
            <Trash size={16} />
          </IconButton>
        </div>
      )}
      <ArrowSquareOut
        size={18}
        className={styles.linkItem_external}
        aria-hidden="true"
      />
    </div>
  );
};

export type { LinkItemProps };
