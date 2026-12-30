import { useId } from 'react';
import { ArrowLeft, MagnifyingGlass } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { APPLICATION_STATUSES } from '../searchParams';
import * as styles from '../styles';
import { SessionSummaryCard } from './SessionSummaryCard';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Input } from '@/components/elements/input';
import { RadioGroup } from '@/components/elements/radio-group';
import { underlineLabel } from '@/styles/interaction';

import type { Route } from 'next';
import type { ComponentProps } from 'react';
import type { ApplicationSearchParams } from '../searchParams';

type ApplicationStatus = ApplicationSearchParams['status'];

type ApplicationsSidePanelProps = ComponentProps<typeof SessionSummaryCard> & {
  backHref: Route;
  counts: Record<ApplicationStatus, number>;
  status: ApplicationStatus;
  q: string;
  onStatusChange: (status: ApplicationStatus) => void;
  onSearchChange: (q: string) => void;
};

const STATUS_LABELS = {
  all: 'すべて',
  pending: '承認待ち',
  confirmed: '承認済み',
} satisfies Record<ApplicationStatus, string>;

/** セッションの要約と、参加申請の絞り込みを表示する。 */
export const ApplicationsSidePanel = ({
  backHref,
  summary,
  occupied,
  spectatorCount,
  counts,
  status,
  q,
  onStatusChange,
  onSearchChange,
}: ApplicationsSidePanelProps) => {
  const titleId = useId();
  const searchId = useId();

  return (
    <BrowsePanel layout="filter" aria-labelledby={titleId}>
      <div className={styles.sidePanel_stack}>
        <Link href={backHref} className={`group ${styles.sidePanel_backLink}`}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span className={underlineLabel}>セッション詳細に戻る</span>
        </Link>

        <SessionSummaryCard
          summary={summary}
          occupied={occupied}
          spectatorCount={spectatorCount}
        />

        <div className={styles.sidePanel_filterSection}>
          <BrowsePanelHeader id={titleId} title="申請の絞り込み" />
          <RadioGroup
            variant="list"
            orientation="vertical"
            aria-label="状態"
            name="application-status"
            items={APPLICATION_STATUSES.map((value) => ({
              value,
              label: STATUS_LABELS[value],
              count: { value: counts[value], unit: '件' },
            }))}
            value={status}
            onValueChange={({ value }) => {
              const next = APPLICATION_STATUSES.find(
                (option) => option === value,
              );
              if (!isNil(next)) onStatusChange(next);
            }}
          />
        </div>

        <div className={styles.sidePanel_filterSection}>
          <label htmlFor={searchId} className={styles.sidePanel_searchLabel}>
            申請者名で検索
          </label>
          <Input
            id={searchId}
            type="search"
            focusStyle="field"
            placeholder="例: はなこ"
            prefix={<MagnifyingGlass size={16} aria-hidden="true" />}
            value={q}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>
      </div>
    </BrowsePanel>
  );
};
