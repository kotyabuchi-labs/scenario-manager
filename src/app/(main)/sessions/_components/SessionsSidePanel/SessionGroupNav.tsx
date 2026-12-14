'use client';

import Link from 'next/link';
import { isNil } from 'ramda';

import { serializeUpcomingSearchParams } from '../../searchParams';
import { UPCOMING_GROUP_LABELS, UPCOMING_GROUPS } from '../../upcomingGroups';
import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { underlineLabel } from '@/styles/interaction';

type UpcomingGroup = (typeof UPCOMING_GROUPS)[number];

type SessionGroupNavProps = {
  counts?: Record<UpcomingGroup, number | undefined>;
  onNavigate?: () => void;
};

/** 履歴から予定の各グループへ移動できるリンクを表示する。 */
export const SessionGroupNav = ({
  counts,
  onNavigate,
}: SessionGroupNavProps) => {
  const navigate = isNil(onNavigate) ? {} : { onNavigate };

  return (
    <nav aria-label="表示の切り替え">
      <ul className={styles.sessionGroupNav_list}>
        {UPCOMING_GROUPS.map((group) => {
          const count = counts?.[group];

          return (
            <li key={group}>
              <Link
                href={{
                  pathname: '/sessions',
                  search: serializeUpcomingSearchParams({ group }),
                }}
                className={styles.sessionGroupNav_link}
                {...navigate}
              >
                <span className={underlineLabel}>
                  {UPCOMING_GROUP_LABELS[group]}
                </span>
                {!isNil(count) && (
                  <>
                    <span className={styles.sessionGroupNav_srOnly}>
                      {` ${count}件`}
                    </span>
                    <Badge
                      size="sm"
                      variant="muted"
                      className={styles.sessionGroupNav_count}
                      aria-hidden="true"
                    >
                      {count}
                    </Badge>
                  </>
                )}
              </Link>
            </li>
          );
        })}
        <li>
          <Link
            href="/sessions/history"
            aria-current="page"
            className={styles.sessionGroupNav_link}
            {...navigate}
          >
            <span className={underlineLabel}>過去のセッション</span>
          </Link>
        </li>
      </ul>
    </nav>
  );
};

export type { SessionGroupNavProps };
