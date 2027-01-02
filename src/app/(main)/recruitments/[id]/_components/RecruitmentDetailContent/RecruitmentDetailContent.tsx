'use client';

import { BookOpen, Heart } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import {
  RecruitmentApplyCard,
  useApplicationStatus,
} from '../RecruitmentApplyCard';
import { RecruitmentJoinSteps } from './RecruitmentJoinSteps';
import { RecruitmentMembers } from './RecruitmentMembers';
import { RecruitmentSummary } from './RecruitmentSummary';
import * as styles from './styles';

import { SessionDetailBackLink } from '@/app/(main)/sessions/[id]/_components/SessionDetailBackLink';
import {
  BrowsePanel,
  browseDetailTitle,
} from '@/components/blocks/BrowsePanel';
import { ParticipantRoleBadge } from '@/components/blocks/ParticipantRoleBadge';
import { SectionToc } from '@/components/blocks/SectionToc';
import { SessionPhaseBadge } from '@/components/blocks/SessionPhaseBadge';
import { Avatar } from '@/components/elements/avatar';
import { Badge } from '@/components/elements/badge';
import { Card } from '@/components/elements/card/card';
import { ParticipantTypes } from '@/db/enum';
import { parseTimestamp } from '@/lib/dateTime';
import { WITHDRAWN_USER_NAME } from '@/lib/withdrawnUser';

import type { SessionDetailView } from '@/app/(main)/sessions/interface';
import type {
  ApplicationStatus,
  RecruitmentApplyCardProps,
} from '../RecruitmentApplyCard';

type RecruitmentDetailContentProps = Pick<
  RecruitmentApplyCardProps,
  'onApply' | 'onCancel'
> & {
  session: SessionDetailView;
  currentUserId: string | null;
  participantStatus?: ApplicationStatus;
};

const about = { id: 'recruitment-about', label: '募集文' };
const members = { id: 'recruitment-members', label: '参加者' };
const steps = { id: 'recruitment-steps', label: '参加までの流れ' };
const tocSections = [about, members, steps];

const recruitmentDate = new Intl.DateTimeFormat('ja-JP', {
  month: 'long',
  day: 'numeric',
  timeZone: 'Asia/Tokyo',
});

/** 募集内容と参加申請を、同じ詳細ペインに表示する。 */
export const RecruitmentDetailContent = ({
  session,
  currentUserId,
  participantStatus,
  onApply,
  onCancel,
}: RecruitmentDetailContentProps) => {
  const { keeper, scenario } = session;
  const keeperUser = session.participants.find(
    ({ userId }) => userId === keeper?.userId,
  )?.user;
  const keeperName = keeperUser?.nickname || keeper?.userName;
  const keeperImage = keeperUser?.image;

  // フックの関数をカードにそのまま渡すと E2E 台帳の解析が追えないので、渡す所で関数に包む
  const { isPending, showPending, changeStatus } = useApplicationStatus({
    sessionId: session.gameSessionId,
    participantStatus,
  });

  return (
    <BrowsePanel
      layout="detail"
      detailLayout="withIntro"
      fixedHeader={
        <div className={styles.intro_back}>
          <SessionDetailBackLink />
        </div>
      }
    >
      <article className={styles.article}>
        <div className={styles.intro}>
          <header className={styles.intro_header}>
            <div className={styles.intro_badges}>
              <SessionPhaseBadge phase={session.sessionPhase} />
              {scenario?.system ? (
                <span className={styles.intro_system}>
                  {scenario.system.name}
                </span>
              ) : null}
              {session.isBeginnerFriendly ? (
                <span className={styles.intro_beginner}>
                  <Heart size={14} aria-hidden="true" />
                  初心者歓迎
                </span>
              ) : null}
              {isPending ? <Badge variant="neutral">申請中</Badge> : null}
            </div>
            <h1 className={browseDetailTitle}>{session.sessionName}</h1>
            <div className={styles.intro_metadata}>
              {keeper && !isNil(keeper.userName) && keeperName ? (
                <Link
                  href={`/users/@${keeper.userName}`}
                  className={styles.intro_link}
                >
                  <Avatar
                    size="md"
                    shape="square"
                    {...(keeperImage ? { src: keeperImage } : {})}
                    initial={Array.from(keeperName)[0] ?? ''}
                  />
                  <ParticipantRoleBadge
                    participant={ParticipantTypes.KEEPER.value}
                  />
                  <strong>{keeperName}</strong>
                </Link>
              ) : isNil(keeper) ? (
                <span>{ParticipantTypes.KEEPER.shortLabel} 未定</span>
              ) : (
                <span className={styles.intro_person}>
                  <Avatar
                    size="md"
                    shape="square"
                    initial={Array.from(WITHDRAWN_USER_NAME)[0] ?? ''}
                  />
                  <ParticipantRoleBadge
                    participant={ParticipantTypes.KEEPER.value}
                  />
                  <strong>{WITHDRAWN_USER_NAME}</strong>
                </span>
              )}
              {scenario ? (
                <Link
                  href={`/scenarios/${scenario.scenarioId}`}
                  className={styles.intro_link}
                >
                  <BookOpen size={16} aria-hidden="true" />
                  <span>
                    シナリオ <strong>{scenario.name}</strong>
                  </span>
                </Link>
              ) : (
                <span>シナリオ未設定</span>
              )}
              <span>
                募集開始{' '}
                <time dateTime={session.createdAt}>
                  {recruitmentDate.format(parseTimestamp(session.createdAt))}
                </time>
              </span>
            </div>
          </header>
          <RecruitmentSummary session={session} />
        </div>

        <aside className={styles.aside} aria-label="募集の案内">
          <RecruitmentApplyCard
            sessionId={session.gameSessionId}
            sessionPhase={session.sessionPhase}
            hasKeeper={!isNil(keeper)}
            isLoggedIn={!isNil(currentUserId)}
            isPending={isPending}
            onApplying={() => showPending()}
            onStatusChange={(status) => changeStatus(status)}
            onApply={onApply}
            onCancel={onCancel}
          />
          <SectionToc sections={tocSections} appearance="rows" />
        </aside>

        <div className={styles.body} data-browse-panel-detail-body>
          <section
            id={about.id}
            aria-labelledby={`${about.id}-title`}
            className={styles.section}
          >
            <h2 id={`${about.id}-title`} className={styles.srOnly}>
              {about.label}
            </h2>
            <Card
              asChild
              radius="md"
              padding="none"
              className={styles.description}
            >
              <p>
                {session.sessionDescription?.trim() || '募集文はありません'}
              </p>
            </Card>
          </section>
          <RecruitmentMembers
            id={members.id}
            label={members.label}
            session={session}
          />
          <RecruitmentJoinSteps
            id={steps.id}
            label={steps.label}
            isPending={isPending}
          />
        </div>
      </article>
    </BrowsePanel>
  );
};

export type { RecruitmentDetailContentProps };
