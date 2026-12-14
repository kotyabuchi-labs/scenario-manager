import Link from 'next/link';

import {
  BrowseCompactRowContent,
  browseCompactRow,
} from '@/components/blocks/BrowsePanel';
import { DateBlock } from '@/components/elements/DateBlock';
import { formatSeatLabel, getRecruitmentDate } from '@/lib/recruitmentCard';

import type { Route } from 'next';
import type { Ref } from 'react';
import type { PublicSession } from '../../../sessions/interface';

type RecruitmentCompactRowProps = {
  session: PublicSession;
  listQuery: string;
  isSelected: boolean;
  ref?: Ref<HTMLAnchorElement>;
};

export const RecruitmentCompactRow = ({
  session,
  listQuery,
  isSelected,
  ref,
}: RecruitmentCompactRowProps) => {
  const date = getRecruitmentDate(
    session.scheduleTimeBlocks,
    session.scheduleDate,
  );
  const seats = formatSeatLabel(session.remainingSeatCount, session.maxPlayer);

  return (
    <Link
      ref={ref}
      href={`/recruitments/${session.gameSessionId}${listQuery}` as Route}
      prefetch={false}
      aria-current={isSelected ? 'page' : undefined}
      className={browseCompactRow}
    >
      <BrowseCompactRowContent
        leading={
          <DateBlock date={date} size="small" isHighlighted={isSelected} />
        }
        eyebrow={session.systemName}
        title={session.sessionName || session.scenarioName}
        summary={seats.status}
      />
    </Link>
  );
};
