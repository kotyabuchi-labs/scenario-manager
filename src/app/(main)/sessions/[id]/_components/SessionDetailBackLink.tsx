'use client';

import { ArrowLeft } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { isNil } from 'ramda';

import { buildSessionListHref, getSessionListPath } from '../../routeState';
import * as styles from '../styles';

type SessionDetailBackLinkProps = {
  hideInTwoPane?: boolean;
};

export const SessionDetailBackLink = ({
  hideInTwoPane = false,
}: SessionDetailBackLinkProps) => {
  const pathname = usePathname();
  const search = useSearchParams();
  const listPath = getSessionListPath(pathname);
  if (isNil(listPath)) return null;

  return (
    <header
      className={styles.detailBar({
        narrowOnly:
          hideInTwoPane &&
          (listPath === '/sessions' || listPath === '/sessions/history'),
      })}
    >
      <span>
        {listPath === '/recruitments' ? '募集詳細' : 'セッション詳細'}
      </span>
      <Link
        href={buildSessionListHref(listPath, search)}
        className={styles.detailBackLink}
      >
        <ArrowLeft size={16} aria-hidden="true" />
        一覧に戻る
      </Link>
    </header>
  );
};
