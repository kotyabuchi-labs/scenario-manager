import { Fragment } from 'react';

import * as styles from '../styles';
import * as countdownStyles from './SessionCountdownCard/styles';
import { SessionDetailFrame } from './SessionDetailFrame';
import * as statsStyles from './SessionStats/styles';
import * as linkStyles from './ToolsSection/styles';

import { browseDetailTitle } from '@/components/blocks/BrowsePanel';
import { mobileToc } from '@/components/blocks/BrowsePanel/tocStyles';
import {
  participantCard,
  participantCard_header,
} from '@/components/blocks/ParticipantCard/styles';
import * as tocStyles from '@/components/blocks/SectionToc/styles';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

const phaseSteps = [
  { id: 'recruiting', width: 36 },
  { id: 'preparation', width: 48 },
  { id: 'inProgress', width: 60 },
  { id: 'completed', width: 36 },
];

const sections = [
  {
    id: 'basic',
    headingWidth: 72,
    tocWidth: 48,
    content: (
      <div className={styles.info_details}>
        {[54, 64, 48, 80, 40, 60].map((width) => (
          <div key={width} className={styles.info_detailItem}>
            <Skeleton width={width} height={16} withA11y={false} />
            <Skeleton width="70%" height={20} withA11y={false} />
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 'description',
    headingWidth: 72,
    tocWidth: 48,
    content: <Skeleton lines={3} withA11y={false} />,
  },
  {
    id: 'participants',
    headingWidth: 56,
    tocWidth: 36,
    content: (
      <ul className={styles.participants_list}>
        {[92, 76].map((width) => (
          <li key={width} className={participantCard({ variant: 'member' })}>
            <div className={participantCard_header()}>
              <Skeleton
                variant="circle"
                width={40}
                height={40}
                withA11y={false}
              />
              <Skeleton width={width} height={18} withA11y={false} />
            </div>
          </li>
        ))}
      </ul>
    ),
  },
  {
    id: 'tools',
    headingWidth: 96,
    tocWidth: 72,
    content: (
      <div className={linkStyles.linkItem}>
        <Skeleton variant="rectangle" width={44} height={44} withA11y={false} />
        <div className={linkStyles.linkItem_content}>
          <Skeleton width={100} height={18} withA11y={false} />
          <Skeleton width="55%" height={14} withA11y={false} />
        </div>
      </div>
    ),
  },
  {
    id: 'memo',
    headingWidth: 72,
    tocWidth: 48,
    content: (
      <div className={styles.memo_content}>
        <Skeleton lines={2} withA11y={false} />
      </div>
    ),
  },
  {
    id: 'timeline',
    headingWidth: 112,
    tocWidth: 84,
    content: (
      <ol className={styles.timeline_list}>
        {['52%', '44%'].map((width) => (
          <li key={width} className={styles.timeline_item}>
            <span className={styles.timeline_marker} />
            <div className={styles.timeline_content}>
              <Skeleton width={width} height={20} withA11y={false} />
              <Skeleton width={64} height={16} withA11y={false} />
            </div>
          </li>
        ))}
      </ol>
    ),
  },
];

/** セッション詳細の導入、進行、目次と各区画の読み込み表示。 */
export const SessionDetailSkeleton = () => (
  <SkeletonStatus label="セッション詳細を読み込み中">
    <SessionDetailFrame
      backBar={
        <div className={styles.detailBar({ narrowOnly: true })}>
          <Skeleton width={88} height={14} withA11y={false} />
          <div className={styles.detailBackLink}>
            <Skeleton width={96} height={14} withA11y={false} />
          </div>
        </div>
      }
      mobileToc={
        <div className={mobileToc} data-browse-panel-detail-toc>
          <Skeleton
            width={68}
            height="var(--sizes-control-sm)"
            withA11y={false}
          />
        </div>
      }
      aside={
        <div className={styles.detailAsideContents}>
          <div>
            <div className={styles.detailTocTitle}>
              <Skeleton width={32} height={18} withA11y={false} />
            </div>
            <div className={tocStyles.nav()}>
              {sections.map(({ id, tocWidth }) => (
                <div
                  className={tocStyles.rowItem({ progress: false })}
                  key={id}
                >
                  <Skeleton width={tocWidth} height={14} withA11y={false} />
                </div>
              ))}
            </div>
          </div>
          <div className={countdownStyles.card}>
            <Skeleton width={64} height={24} withA11y={false} />
            <Skeleton width={84} height={36} withA11y={false} />
            <Skeleton width="76%" height={20} withA11y={false} />
            <Skeleton width="full" height={16} withA11y={false} />
          </div>
        </div>
      }
      intro={
        <>
          <header className={styles.detailIntro}>
            <div className={styles.detailSystem}>
              <Skeleton width={112} height={20} withA11y={false} />
            </div>
            <div className={browseDetailTitle}>
              <Skeleton width="72%" height={40} withA11y={false} />
            </div>
            <div className={styles.detailChips}>
              <Skeleton
                variant="circle"
                width={64}
                height={24}
                withA11y={false}
              />
              <Skeleton
                variant="circle"
                width={84}
                height={24}
                withA11y={false}
              />
              <Skeleton
                variant="circle"
                width={96}
                height={24}
                withA11y={false}
              />
            </div>
            <div className={styles.detailScenario}>
              <Skeleton width={148} height={18} withA11y={false} />
            </div>
          </header>

          <div className={styles.phaseOverview}>
            <div className={styles.phaseOverview_row}>
              <ol className={styles.phaseOverview_track}>
                {phaseSteps.map(({ id, width }) => (
                  <li key={id} className={styles.phaseOverview_trackItem()}>
                    <span
                      className={styles.phaseOverview_marker({
                        state: 'pending',
                      })}
                    >
                      <Skeleton width={36} height={36} withA11y={false} />
                    </span>
                    <Skeleton width={width} height={14} withA11y={false} />
                  </li>
                ))}
              </ol>
              <div className={styles.sessionActions_inline}>
                <Skeleton
                  width={108}
                  height="var(--sizes-control-md)"
                  withA11y={false}
                />
                <Skeleton
                  width="var(--sizes-control-xs)"
                  height="var(--sizes-control-xs)"
                  withA11y={false}
                />
              </div>
            </div>
          </div>

          <div className={statsStyles.stats}>
            {[42, 36, 48, 60].map((width) => (
              <div key={width} className={statsStyles.tile}>
                <Skeleton width={width} height={16} withA11y={false} />
                <Skeleton width="72%" height={20} withA11y={false} />
              </div>
            ))}
          </div>
        </>
      }
    >
      {sections.map(({ id, headingWidth, content }) => (
        <Fragment key={id}>
          {(id === 'participants' || id === 'timeline') && (
            <hr className={styles.subtleHr} />
          )}
          <div className={styles.detailSection}>
            <Skeleton width={headingWidth} height={24} withA11y={false} />
            {content}
          </div>
        </Fragment>
      ))}
    </SessionDetailFrame>
  </SkeletonStatus>
);
