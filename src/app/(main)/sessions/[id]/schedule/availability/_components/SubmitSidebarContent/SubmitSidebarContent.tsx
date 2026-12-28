'use client';

import { useId, useState } from 'react';
import { differenceInCalendarDays, format, isSameDay } from 'date-fns';
import { ja } from 'date-fns/locale';

import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { ParticipantCard } from '@/components/blocks/ParticipantCard';
import { Chip } from '@/components/elements/Chip';
import { sortTimeBlocksByStart } from '@/lib/availability/timeBlockUtils';
import { parseTimestamp } from '@/lib/dateTime';
import { jst } from '@/lib/jst';

import type {
  AvailabilityTimeBlockInput,
  AvailabilityTimeBlockWithUser,
  ScheduleMember,
  WithdrawnMember,
} from '../../interface';

type SubmitSidebarContentProps = {
  selectedDate: Date;
  members: ScheduleMember[];
  myTimeBlocks: AvailabilityTimeBlockInput[];
  otherUserTimeBlocks: AvailabilityTimeBlockWithUser[];
  withdrawnMembers: WithdrawnMember[];
  disabled?: boolean;
  onClickTimeBlock: (
    timeBlock: AvailabilityTimeBlockInput,
  ) => { ok: true } | { ok: false; message: string };
};

const noTimeBlocksMessage = 'この日は参加できる時間がありません';

const formatTimeChipLabel = ({
  startAt,
  endAt,
}: AvailabilityTimeBlockInput) => {
  const start = parseTimestamp(startAt);
  const end = parseTimestamp(endAt);
  const dayDifference = differenceInCalendarDays(end, start, jst);
  const endTime = format(end, 'HH:mm', jst);
  const endLabel =
    dayDifference > 1
      ? format(end, 'M/d HH:mm', jst)
      : dayDifference === 1
        ? `翌${endTime}`
        : endTime;
  return `${format(start, 'HH:mm', jst)}〜${endLabel}`;
};

const timeBlockKey = ({ startAt, endAt }: AvailabilityTimeBlockInput) =>
  `${parseTimestamp(startAt).getTime()}-${parseTimestamp(endAt).getTime()}`;

/** 選んだ日のスケジュールを参加者ごとに表示する。 */
export const SubmitSidebarContent = ({
  selectedDate,
  members,
  myTimeBlocks,
  otherUserTimeBlocks,
  withdrawnMembers,
  disabled = false,
  onClickTimeBlock,
}: SubmitSidebarContentProps) => {
  const sidebarId = useId();
  const withdrawnId = `${sidebarId}-withdrawn`;
  const [toggleFailure, setToggleFailure] = useState<{
    message: string;
    myTimeBlocks: AvailabilityTimeBlockInput[];
  }>();
  // 自分のスケジュールが変わったら、前に出した理由は当てはまらない
  const toggleError =
    toggleFailure?.myTimeBlocks === myTimeBlocks ? toggleFailure.message : '';
  const others = members.filter((member) => !member.isCurrentUser);
  const submittedCount = others.filter((member) => member.hasSubmitted).length;
  const selectedKeys = new Set(myTimeBlocks.map(timeBlockKey));
  const blocksByUser = new Map<
    ScheduleMember['userId'],
    AvailabilityTimeBlockInput[]
  >();

  const blocksForDay = otherUserTimeBlocks.filter(({ startAt }) =>
    isSameDay(startAt, selectedDate, jst),
  );
  for (const { userId, startAt, endAt } of sortTimeBlocksByStart(
    blocksForDay,
  )) {
    const timeBlock = { startAt, endAt };
    const userBlocks = blocksByUser.get(userId);
    if (userBlocks) {
      userBlocks.push(timeBlock);
    } else {
      blocksByUser.set(userId, [timeBlock]);
    }
  }

  const dayLabel = format(selectedDate, 'M月d日（EEE）', {
    ...jst,
    locale: ja,
  });
  const handleToggle = (timeBlock: AvailabilityTimeBlockInput) => {
    const result = onClickTimeBlock(timeBlock);
    setToggleFailure(
      result.ok ? undefined : { message: result.message, myTimeBlocks },
    );
  };

  return (
    <BrowsePanel>
      <div className={styles.sidebar}>
        <BrowsePanelHeader
          title="他の人のスケジュール"
          description={`${dayLabel} / 提出 ${submittedCount} / ${others.length}人`}
        />
        {blocksForDay.length > 0 ? (
          <p className={styles.message}>
            時間帯を選ぶと、自分のスケジュールに追加・解除できます。
          </p>
        ) : null}
        {toggleError ? (
          <p className={styles.error} role="alert">
            {toggleError}
          </p>
        ) : null}
        {others.length > 0 ? (
          <ul className={styles.memberList}>
            {others.map((member) => {
              const blocks = blocksByUser.get(member.userId) ?? [];
              const memberNameId = `${sidebarId}-${member.userId}`;
              return (
                <ParticipantCard
                  key={member.userId}
                  variant="schedule"
                  name={member.userName}
                  nameId={memberNameId}
                  image={member.image ?? null}
                  participantType={member.participantType}
                  isHost={member.isHost}
                  detail={
                    blocks.length > 0
                      ? undefined
                      : member.hasSubmitted
                        ? noTimeBlocksMessage
                        : 'まだ提出していません'
                  }
                >
                  {blocks.length > 0 ? (
                    <fieldset
                      className={styles.chips}
                      aria-labelledby={memberNameId}
                    >
                      {blocks.map((timeBlock) => {
                        const key = timeBlockKey(timeBlock);
                        return (
                          <Chip
                            key={key}
                            className={styles.timeChip}
                            label={formatTimeChipLabel(timeBlock)}
                            selected={selectedKeys.has(key)}
                            disabled={disabled}
                            onClick={() => handleToggle(timeBlock)}
                          />
                        );
                      })}
                    </fieldset>
                  ) : null}
                </ParticipantCard>
              );
            })}
          </ul>
        ) : (
          <p className={styles.message}>他の参加者はいません</p>
        )}
        {withdrawnMembers.length > 0 ? (
          <section className={styles.withdrawn} aria-labelledby={withdrawnId}>
            <h3 id={withdrawnId} className={styles.withdrawn_heading}>
              参加していない人
            </h3>
            <ul className={styles.memberList}>
              {withdrawnMembers.map(
                ({ userId, userName, image, timeBlocks }) => (
                  <ParticipantCard
                    key={userId}
                    variant="withdrawn"
                    name={userName}
                    image={image}
                    detail={
                      sortTimeBlocksByStart(
                        timeBlocks.filter(({ startAt }) =>
                          isSameDay(startAt, selectedDate, jst),
                        ),
                      )
                        .map(formatTimeChipLabel)
                        .join('、') || noTimeBlocksMessage
                    }
                  />
                ),
              )}
            </ul>
          </section>
        ) : null}
      </div>
    </BrowsePanel>
  );
};
