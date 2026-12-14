import * as applyStyles from './RecruitmentApplyCard/styles';
import * as styles from './RecruitmentDetailContent/styles';

import * as sessionStyles from '@/app/(main)/sessions/[id]/styles';
import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { heading, headingRow } from '@/components/blocks/BrowsePanel/styles';
import {
  participantCard,
  participantCard_copy,
  participantCard_header,
} from '@/components/blocks/ParticipantCard/styles';
import * as tocStyles from '@/components/blocks/SectionToc/styles';
import { Card } from '@/components/elements/card/card';
import * as radioStyles from '@/components/elements/radio-group/styles';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

const summaryItems = [
  { key: 'date', hasHint: true },
  { key: 'capacity', hasHint: true },
  { key: 'playtime', hasHint: false },
  { key: 'tools', hasHint: false },
];

/** 募集詳細の読み込み中に本文と申請欄の位置を保つ。 */
export const RecruitmentDetailSkeleton = () => (
  <SkeletonStatus label="募集の詳細を読み込み中">
    <BrowsePanel
      layout="detail"
      detailLayout="withIntro"
      fixedHeader={
        <div className={styles.intro_back}>
          <div className={sessionStyles.detailBar()}>
            <Skeleton width={56} height={20} withA11y={false} />
            <div className={sessionStyles.detailBackLink}>
              <Skeleton width={100} height={20} withA11y={false} />
            </div>
          </div>
        </div>
      }
    >
      <article className={styles.article}>
        <div className={styles.intro}>
          <header className={styles.intro_header}>
            <div className={styles.intro_badges}>
              <Skeleton
                variant="circle"
                width={64}
                height={26}
                withA11y={false}
              />
              <Skeleton
                variant="circle"
                width={116}
                height={26}
                withA11y={false}
              />
              <Skeleton
                variant="circle"
                width={84}
                height={26}
                withA11y={false}
              />
            </div>
            <Skeleton width="85%" height={36} withA11y={false} />
            <div className={styles.intro_metadata}>
              <div className={styles.intro_link}>
                <Skeleton
                  variant="rectangle"
                  width={32}
                  height={32}
                  withA11y={false}
                />
                <Skeleton width={84} height={16} withA11y={false} />
              </div>
              <div className={styles.intro_link}>
                <Skeleton width={128} height={16} withA11y={false} />
              </div>
              <Skeleton width={120} height={16} withA11y={false} />
            </div>
          </header>
          <div className={styles.summary}>
            {summaryItems.map(({ key, hasHint }) => (
              <Card
                key={key}
                radius="md"
                padding="md"
                className={styles.summary_card}
              >
                <Skeleton width="55%" height={14} withA11y={false} />
                <div className={styles.summary_item}>
                  <Skeleton width="82%" height={20} withA11y={false} />
                  {hasHint ? (
                    <Skeleton width="62%" height={16} withA11y={false} />
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        </div>

        <aside className={styles.aside}>
          <Card padding="none" className={applyStyles.card}>
            <div className={applyStyles.card_heading}>
              <Skeleton width={142} height={23} withA11y={false} />
              <Skeleton width="72%" height={18} withA11y={false} />
            </div>
            <div className={applyStyles.card_form}>
              <div
                className={radioStyles.radioGroup_items({ variant: 'card' })}
              >
                {[1, 2].map((option) => (
                  <div
                    key={option}
                    className={radioStyles.radioGroup_item({ variant: 'card' })}
                  >
                    <Skeleton
                      variant="circle"
                      width={18}
                      className={radioStyles.radioGroup_itemControl({
                        variant: 'card',
                      })}
                      withA11y={false}
                    />
                    <Skeleton width={84} height={22} withA11y={false} />
                    <Skeleton width="70%" height={18} withA11y={false} />
                  </div>
                ))}
              </div>
              <div className={applyStyles.card_message}>
                <Skeleton width={146} height={20} withA11y={false} />
                <Skeleton variant="rectangle" height={112} withA11y={false} />
              </div>
              <Skeleton
                variant="rectangle"
                height="var(--sizes-control-md)"
                withA11y={false}
              />
            </div>
          </Card>
          <div className={tocStyles.nav({ orientation: 'vertical' })}>
            {[64, 72, 124].map((width) => (
              <div
                key={width}
                className={tocStyles.rowItem({ progress: false })}
              >
                <Skeleton width={width} height={16} withA11y={false} />
              </div>
            ))}
          </div>
        </aside>

        <div className={styles.body} data-browse-panel-detail-body>
          <section className={styles.section}>
            <Card radius="md" padding="none" className={styles.description}>
              <Skeleton variant="text" lines={4} withA11y={false} />
            </Card>
          </section>
          <section className={styles.section}>
            <div className={heading({ layout: 'detail' })}>
              <Skeleton width={76} height={27} withA11y={false} />
              <Skeleton
                variant="circle"
                width={56}
                height={20}
                withA11y={false}
              />
            </div>
            <div className={styles.members_list}>
              {[1, 2].map((member) => (
                <div
                  key={member}
                  className={participantCard({ variant: 'member' })}
                >
                  <div className={participantCard_header()}>
                    <Skeleton
                      variant="circle"
                      width={40}
                      height={40}
                      withA11y={false}
                    />
                    <div className={participantCard_copy}>
                      <Skeleton width="74%" height={18} withA11y={false} />
                    </div>
                    <Skeleton
                      variant="circle"
                      width={28}
                      height={18}
                      withA11y={false}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
          <section className={styles.section}>
            <div className={headingRow({ layout: 'detail' })}>
              <Skeleton width={124} height={27} withA11y={false} />
            </div>
            <div className={styles.steps_list}>
              {[1, 2, 3].map((step) => (
                <Card
                  key={step}
                  radius="md"
                  padding="md"
                  className={styles.steps_card}
                >
                  <div className={styles.steps_header}>
                    <Skeleton
                      variant="circle"
                      width={28}
                      className={styles.skeleton_stepMarker}
                      withA11y={false}
                    />
                    <Skeleton width="68%" height={18} withA11y={false} />
                  </div>
                  <Skeleton variant="text" lines={2} withA11y={false} />
                </Card>
              ))}
            </div>
          </section>
        </div>
      </article>
    </BrowsePanel>
  </SkeletonStatus>
);
