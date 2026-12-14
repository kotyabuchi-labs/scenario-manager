import Link from 'next/link';

import {
  BrowseCompactRowContent,
  browseCompactRow,
} from '@/components/blocks/BrowsePanel';
import { DateBlock } from '@/components/elements/DateBlock';

import type { Route } from 'next';
import type { Ref } from 'react';

type HistoryCompactRowProps = {
  href: Route;
  date: string | null | undefined;
  systemName: string;
  title: string;
  roleLabel: string;
  phaseLabel: string;
  isSelected: boolean;
  ref?: Ref<HTMLAnchorElement>;
};

/** 履歴詳細の左ペインに並ぶ、過去のセッションへのリンク。 */
export const HistoryCompactRow = ({
  href,
  date,
  systemName,
  title,
  roleLabel,
  phaseLabel,
  isSelected,
  ref,
}: HistoryCompactRowProps) => (
  <li>
    <Link
      ref={ref}
      href={href}
      prefetch={false}
      aria-current={isSelected ? 'page' : undefined}
      className={browseCompactRow}
    >
      <BrowseCompactRowContent
        leading={
          <DateBlock date={date} size="small" isHighlighted={isSelected} />
        }
        eyebrow={systemName}
        title={title}
        summary={`${roleLabel}・${phaseLabel}`}
      />
    </Link>
  </li>
);
