import { isNil } from 'ramda';

import { SessionDetailFrame } from '../../../[id]/_components/SessionDetailFrame';
import * as statsStyles from '../../../[id]/_components/SessionStats/styles';
import * as detailStyles from '../../../[id]/styles';
import * as styles from './styles';

import {
  participantCard,
  participantCard_copy,
  participantCard_header,
  participantCard_roles,
} from '@/components/blocks/ParticipantCard/styles';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

export const EndedSessionDetailSkeleton = () => (
  <SkeletonStatus label="セッションを読み込み中">
    <SessionDetailFrame
      asideBelowContent
      backBar={
        <div className={detailStyles.detailBar({ narrowOnly: true })}>
          <Skeleton width={88} height={14} withA11y={false} />
          <div className={detailStyles.detailBackLink}>
            <Skeleton width={96} height={14} withA11y={false} />
          </div>
        </div>
      }
      intro={
        <header className={styles.endedHeader_root}>
          <div className={styles.endedHeader_chips}>
            {[48, 136, 80].map((width) => (
              <Skeleton
                key={width}
                variant="circle"
                width={width}
                height={28}
                withA11y={false}
              />
            ))}
          </div>
          <div className={styles.endedSkeleton_title}>
            <Skeleton width="72%" height={28} withA11y={false} />
          </div>
          <div className={styles.endedHeader_meta}>
            <div className={styles.endedHeader_link}>
              <Skeleton variant="circle" width={28} withA11y={false} />
              <Skeleton width={72} height={14} withA11y={false} />
            </div>
            <Skeleton width={176} height={14} withA11y={false} />
            <Skeleton width={88} height={14} withA11y={false} />
          </div>
        </header>
      }
      aside={
        <>
          <div className={styles.playedScenario_card}>
            <div className={styles.playedScenario_cover}>
              <Skeleton height="100%" withA11y={false} />
            </div>
            <div className={styles.playedScenario_copy}>
              <div className={styles.endedSkeleton_scenarioCaption}>
                <Skeleton width={96} height={12} withA11y={false} />
              </div>
              <div className={styles.endedSkeleton_line}>
                <Skeleton width="76%" height={16} withA11y={false} />
              </div>
              <div className={styles.endedSkeleton_scenarioReviews}>
                <Skeleton width="66%" height={14} withA11y={false} />
              </div>
            </div>
          </div>
          <Skeleton
            variant="rectangle"
            height="var(--sizes-control-md)"
            withA11y={false}
          />
        </>
      }
    >
      <div className={statsStyles.stats}>
        {[
          { labelWidth: 42, valueWidth: '78%' },
          { labelWidth: 70, valueWidth: '58%', noteWidth: '72%' },
          { labelWidth: 48, valueWidth: '34%', noteWidth: '60%' },
        ].map(({ labelWidth, valueWidth, noteWidth }) => (
          <div key={labelWidth} className={statsStyles.tile}>
            <div className={styles.endedSkeleton_statLabel}>
              <Skeleton width={labelWidth} height={14} withA11y={false} />
            </div>
            <div className={statsStyles.value}>
              <div className={styles.endedSkeleton_line}>
                <Skeleton width={valueWidth} height={20} withA11y={false} />
              </div>
              {isNil(noteWidth) ? null : (
                <div className={styles.endedSkeleton_statNote}>
                  <Skeleton width={noteWidth} height={14} withA11y={false} />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className={styles.companions_root}>
        <div className={styles.endedSkeleton_companionsTitle}>
          <Skeleton width={160} height={20} withA11y={false} />
        </div>
        <ul className={styles.companions_list}>
          {['64%', '86%', '78%', '70%'].map((width) => (
            <li key={width} className={participantCard({ variant: 'member' })}>
              <div className={participantCard_header()}>
                <Skeleton variant="circle" width={40} withA11y={false} />
                <div className={participantCard_copy}>
                  <Skeleton width={width} height={16} withA11y={false} />
                </div>
                <div className={participantCard_roles}>
                  <Skeleton
                    variant="circle"
                    width={32}
                    height={24}
                    withA11y={false}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </SessionDetailFrame>
  </SkeletonStatus>
);
