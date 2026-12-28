import { CaretRight, Heart } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { SessionPhaseBadge } from '@/components/blocks/SessionPhaseBadge';
import { Badge } from '@/components/elements/badge';
import { Card } from '@/components/elements/card/card';
import { DateBlock } from '@/components/elements/DateBlock';
import { ParticipantTypes, SessionVisibilities } from '@/db/enum';
import { systemColorStyle } from '@/lib/systemColor';
import { underlineLabel } from '@/styles/interaction';

import type { Route } from 'next';
import type { ReactNode } from 'react';

type SessionCardProps = {
  title: string;
  heading: 'h2' | 'h3';
  href?: Route | undefined;
  prefetch?: false | undefined;
  date?: string | null | undefined;
  isNext?: boolean;
  isSelected?: boolean;
  systemName?: string | null | undefined;
  systemColor?: string | null | undefined;
  phase: string;
  isBeginnerFriendly?: boolean | undefined;
  isKeeperUndecided?: boolean | undefined;
  isFollowersOnly?: boolean | undefined;
  description?: string | null | undefined;
  meta: ReactNode;
  action?: string | undefined;
  details?: ReactNode;
  layout?: styles.SessionCardLayout | undefined;
};

/** セッションと募集に共通する、日付・状態・タイトル・補足情報のカード。 */
export const SessionCard = ({
  title,
  heading: Heading,
  href,
  prefetch,
  date,
  isNext = false,
  isSelected = false,
  systemName,
  systemColor,
  phase,
  isBeginnerFriendly,
  isKeeperUndecided,
  isFollowersOnly,
  description,
  meta,
  action,
  details,
  layout = 'inline',
}: SessionCardProps) => (
  <Card asChild interactive={!isNil(href)} overflow="visible" padding="none">
    <article className={styles.sessionCard_container(layout)}>
      <DateBlock
        date={date}
        isHighlighted={isNext || isSelected}
        accessiblePrefix={isNext ? '次の開催' : undefined}
      />
      <div className={styles.sessionCard_body}>
        <div className={styles.sessionCard_header}>
          <div className={styles.sessionCard_chips}>
            {systemName ? (
              <span
                className={styles.sessionCard_system}
                // biome-ignore lint/plugin: DB 由来のシステム色を CSS 変数で注入する
                style={systemColorStyle(systemColor)}
              >
                {systemName}
              </span>
            ) : null}
            {isBeginnerFriendly ? (
              <span className={styles.sessionCard_beginner}>
                <Heart aria-hidden="true" />
                初心者歓迎
              </span>
            ) : null}
          </div>
          <div className={styles.sessionCard_statusChips}>
            {isFollowersOnly ? (
              <Badge size="xs" variant="subtle">
                {SessionVisibilities.FOLLOWERS_ONLY.label}
              </Badge>
            ) : null}
            {isKeeperUndecided ? (
              <Badge size="xs" variant="subtle">
                {ParticipantTypes.KEEPER.shortLabel}未定
              </Badge>
            ) : null}
            <SessionPhaseBadge phase={phase} />
          </div>
        </div>
        <Heading className={styles.sessionCard_title}>
          {isNil(href) ? (
            title
          ) : (
            <Link
              href={href}
              prefetch={prefetch ?? null}
              className={styles.sessionCard_link}
              aria-current={isSelected ? 'page' : undefined}
            >
              <span className={underlineLabel}>{title}</span>
            </Link>
          )}
        </Heading>
        {description ? (
          <p className={styles.sessionCard_description}>{description}</p>
        ) : null}
        <div className={styles.sessionCard_meta}>
          {meta}
          {action ? (
            <span className={styles.sessionCard_action}>
              {action}
              <CaretRight aria-hidden="true" />
            </span>
          ) : null}
        </div>
        {details}
      </div>
    </article>
  </Card>
);

export type { SessionCardProps };
