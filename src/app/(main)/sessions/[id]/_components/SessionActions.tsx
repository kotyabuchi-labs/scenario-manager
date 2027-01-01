'use client';

import { useContext, useRef, useState, useTransition } from 'react';
import {
  Calendar,
  CheckCircle,
  DotsThreeVertical,
  Megaphone,
  Prohibit,
  SignOut,
  UserPlus,
  XCircle,
} from '@phosphor-icons/react/ssr';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { isNil } from 'ramda';

import { getFullSeatLabel } from '../../participantCount';
import { sessionSubpageHref } from '../../routeState';
import { cancelApplicationAction, updateSessionPhaseAction } from '../actions';
import { isLastKeeper } from '../lastKeeper';
import * as styles from '../styles';
import { CancelApplicationDialog } from './CancelApplicationDialog';
import { CancelSessionDialog } from './CancelSessionDialog';
import { CompleteSessionDialog } from './CompleteSessionDialog';
import { ParticipationRequestDialog } from './ParticipationRequestDialog';
import { ReopenRecruitingDialog } from './ReopenRecruitingDialog';
import { RescheduleDialog } from './RescheduleDialog';
import {
  getAvailableSessionActions,
  getSessionActionGroups,
} from './sessionActionsModel';
import { WithdrawDialog } from './WithdrawDialog';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { AuthPromptContext } from '@/components/blocks/AuthPrompt/authPromptContext';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { Button } from '@/components/elements/button/button';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { LinkButton } from '@/components/elements/link-button';
import { Menu } from '@/components/elements/menu/menu';
import { ParticipantStatuses, SchedulePhases, SessionPhases } from '@/db/enum';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmSave } from '@/lib/confirmSave';
import { formatDateJst } from '@/lib/formatters';
import { unconfirmedMessage } from '@/lib/saveFailureMessage';
import {
  formatSessionSchedule,
  getFirstSessionSchedule,
} from '@/lib/sessionSchedule';
import { underlineLabel } from '@/styles/interaction';

import type { Route } from 'next';
import type { SessionDetailView, UserRole } from '../../interface';
import type { SessionActionDescriptor } from './sessionActionsModel';

const ACTION_MENU_ICON_SIZE = 18;

/** セッションの日程ラベルを導出する */
const getScheduleLabel = ({
  scheduleDate,
  schedulePhase,
  scheduleTimeBlocks,
}: SessionDetailView): string => {
  const schedule = getFirstSessionSchedule(scheduleTimeBlocks, scheduleDate);
  if (!isNil(schedule)) {
    return formatSessionSchedule(schedule);
  }
  if (schedulePhase === SchedulePhases.ADJUSTING.value) {
    return '日程調整中';
  }
  return 'メンバー決定後に調整';
};

type SessionActionsProps = {
  placement?: 'phase' | 'card';
  session: SessionDetailView;
  userRole: UserRole;
  currentUserId: string | null;
  /** 参加者の申請ステータス（guest以外で取得可能な場合） */
  participantStatus?: string | undefined;
  hasAvailabilitySubmission?: boolean;
  /** 基本情報の編集を開き、参加上限の人数に移る */
  onEditCapacity: () => void;
};

const renderActionIcon = (action: SessionActionDescriptor) => {
  switch (action.icon) {
    case 'calendar':
      return <Calendar size={ACTION_MENU_ICON_SIZE} />;
    case 'check-circle':
      return <CheckCircle size={ACTION_MENU_ICON_SIZE} weight="fill" />;
    case 'prohibit':
      return <Prohibit size={ACTION_MENU_ICON_SIZE} />;
    case 'sign-out':
      return <SignOut size={ACTION_MENU_ICON_SIZE} />;
    case 'megaphone':
      return <Megaphone size={ACTION_MENU_ICON_SIZE} />;
    case 'user-plus':
      return <UserPlus size={ACTION_MENU_ICON_SIZE} />;
    case 'x-circle':
      return <XCircle size={ACTION_MENU_ICON_SIZE} />;
    default:
      return null;
  }
};

export const SessionActions = ({
  session,
  userRole,
  currentUserId,
  placement = 'phase',
  participantStatus,
  hasAvailabilitySubmission = false,
  onEditCapacity,
}: SessionActionsProps) => {
  const openAuthPrompt = useContext(AuthPromptContext);
  const [openDialog, setOpenDialog] = useState<NonNullable<
    SessionActionDescriptor['dialog']
  > | null>(null);
  const unconfirmedKey = useRef<string | null>(null);
  const [isPhaseUpdatePending, startPhaseUpdateTransition] = useTransition();
  const [closeRecruitingError, setCloseRecruitingError] = useState<
    string | null
  >(null);
  // 辞退が保存されると GM でなくなるため、ダイアログの文言は開いたときの立場のまま保つ
  const [isLastKeeperWithdraw, setIsLastKeeperWithdraw] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const resolveActionHref = (href: string) => {
    const prefix = `/sessions/${session.gameSessionId}/`;
    return href.startsWith(prefix)
      ? sessionSubpageHref(
          href.slice(prefix.length),
          session.gameSessionId,
          pathname,
          new URLSearchParams(search.toString()),
        )
      : (href as Route);
  };
  const { addMessage } = useSystemMessageActions();

  // 主催者は、参加者としても登録されているときだけ辞退できる
  const isConfirmedParticipant = session.participants.some(
    ({ userId, participantStatus: status }) =>
      userId === currentUserId &&
      status === ParticipantStatuses.CONFIRMED.value,
  );
  const isOnlyKeeper = isLastKeeper(session.participants, currentUserId);
  const isCreator = currentUserId === session.creator.userId;
  const actions = getAvailableSessionActions(
    session.sessionPhase,
    session.schedulePhase,
    userRole,
    participantStatus,
    session.gameSessionId,
    hasAvailabilitySubmission,
    isConfirmedParticipant,
  );

  if (actions.length === 0 && openDialog === null) return null;

  const actionGroups = getSessionActionGroups(actions);

  const handleCloseRecruiting = () => {
    if (isPhaseUpdatePending) return;
    setCloseRecruitingError(null);

    startPhaseUpdateTransition(async () => {
      const result = await confirmSave(
        unconfirmedKey,
        'close-recruiting',
        (isResend) =>
          updateSessionPhaseAction(
            session.gameSessionId,
            SessionPhases.PREPARATION.value,
            session.updatedAt,
            isResend,
          ),
      );

      if (isNil(result)) {
        markSessionListsDirty();
        setCloseRecruitingError(unconfirmedMessage('募集を締め切れた'));
        return;
      }
      if (!result.success) {
        setCloseRecruitingError(result.error.message);
        return;
      }

      markSessionListsDirty();
      setOpenDialog(null);
      addMessage('success', '募集を締め切りました。準備フェーズに移行しました');
      router.refresh();
    });
  };

  /** ダイアログの開閉。ログインし直して入力を戻すときは、ダイアログの側から開く */
  const changeDialog = (
    dialog: NonNullable<typeof openDialog>,
    open: boolean,
  ) => {
    if (open && dialog === 'withdraw') setIsLastKeeperWithdraw(isOnlyKeeper);
    setOpenDialog(open ? dialog : null);
  };

  const handleActionSelect = (action: SessionActionDescriptor) => {
    if (action.type === 'link' && action.href) {
      router.push(resolveActionHref(action.href));
      return;
    }

    if (action.dialog === 'participate' && currentUserId === null) {
      openAuthPrompt({ message: '参加申請にはログインが必要です。' });
      return;
    }
    if (action.dialog) {
      changeDialog(action.dialog, true);
    }
  };

  const renderActionButton = (action: SessionActionDescriptor) => {
    const isPhasePlacement = placement === 'phase';
    // 段階の欄の操作は、隣の「セッションの操作」ボタンと高さをそろえる
    const size = isPhasePlacement
      ? 'xs'
      : action.variant === 'primary'
        ? 'md'
        : 'sm';
    const variant =
      !isPhasePlacement && action.variant === 'primary' ? 'solid' : 'subtle';
    const status = isPhasePlacement ? 'secondary' : action.variant;
    const label = isPhasePlacement ? (
      <span className={underlineLabel}>{action.label}</span>
    ) : (
      action.label
    );
    if (action.type === 'link' && action.href) {
      return (
        <LinkButton
          key={action.id}
          href={resolveActionHref(action.href)}
          size={size}
          variant={variant}
          status={status}
          className={styles.sessionActions_link(
            isPhasePlacement,
            isPhaseUpdatePending,
          )}
          aria-disabled={isPhaseUpdatePending || undefined}
          tabIndex={isPhaseUpdatePending ? -1 : undefined}
          onClick={
            isPhaseUpdatePending
              ? (event: React.MouseEvent<HTMLAnchorElement>) =>
                  event.preventDefault()
              : undefined
          }
        >
          {renderActionIcon(action)}
          {label}
        </LinkButton>
      );
    }

    return (
      <Button
        key={action.id}
        type="button"
        size={size}
        variant={variant}
        status={status}
        className={isPhasePlacement ? styles.phaseAction : undefined}
        prefix={renderActionIcon(action)}
        onClick={() => handleActionSelect(action)}
        disabled={isPhaseUpdatePending}
      >
        {label}
      </Button>
    );
  };

  const renderActionsMenu = () => {
    if (actionGroups.menuActions.length === 0) return null;

    return (
      <div>
        <Menu.Root positioning={{ placement: 'bottom-end' }} size="sm">
          <Menu.Trigger asChild>
            <IconButton
              type="button"
              size="xs"
              variant="outline"
              status="secondary"
              aria-label="セッションの操作"
              disabled={isPhaseUpdatePending}
            >
              <DotsThreeVertical size={18} weight="bold" />
            </IconButton>
          </Menu.Trigger>
          <Menu.Positioner>
            <Menu.Content className={styles.sessionActions_menuContent}>
              {actionGroups.menuActions.map((action) => (
                <Menu.Item
                  key={action.id}
                  value={action.id}
                  onClick={() => handleActionSelect(action)}
                  className={styles.sessionActions_menuItem({
                    danger: action.variant === 'danger',
                  })}
                >
                  {renderActionIcon(action)}
                  <Menu.ItemText>{action.label}</Menu.ItemText>
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Positioner>
        </Menu.Root>
      </div>
    );
  };

  return (
    <>
      {placement === 'card' ? (
        <div className={styles.sessionActions_card}>
          {actionGroups.cardActions.map(renderActionButton)}
        </div>
      ) : (
        <div className={styles.sessionActions_inline}>
          {actionGroups.phaseActions.map(renderActionButton)}
          {renderActionsMenu()}
        </div>
      )}

      <ConfirmDialog
        tone="positive"
        open={openDialog === 'closeRecruiting'}
        onOpenChange={({ open }) => !open && setOpenDialog(null)}
        onExitComplete={() => setCloseRecruitingError(null)}
        title="募集を締め切りますか？"
        confirmLabel="締め切る"
        onConfirm={handleCloseRecruiting}
        pending={isPhaseUpdatePending}
        error={closeRecruitingError}
      />
      <ReopenRecruitingDialog
        sessionId={session.gameSessionId}
        expectedUpdatedAt={session.updatedAt}
        fullSeatLabel={getFullSeatLabel(session)}
        onEditCapacity={onEditCapacity}
        open={openDialog === 'reopenRecruiting'}
        onOpenChange={({ open }) => changeDialog('reopenRecruiting', open)}
      />
      <ParticipationRequestDialog
        sessionId={session.gameSessionId}
        scenarioName={session.scenario?.name}
        system={session.scenario?.system}
        hasKeeper={!isNil(session.keeper)}
        participantCount={
          session.participants.filter(
            (p) => p.participantStatus === ParticipantStatuses.CONFIRMED.value,
          ).length
        }
        scheduleLabel={getScheduleLabel(session)}
        open={openDialog === 'participate'}
        onOpenChange={({ open }) => changeDialog('participate', open)}
      />
      <WithdrawDialog
        sessionId={session.gameSessionId}
        isLastKeeper={isLastKeeperWithdraw}
        isCreator={isCreator}
        open={openDialog === 'withdraw'}
        onOpenChange={({ open }) => changeDialog('withdraw', open)}
      />
      <CancelApplicationDialog
        sessionId={session.gameSessionId}
        onCancel={cancelApplicationAction}
        open={openDialog === 'cancelApplication'}
        onOpenChange={({ open }) => !open && setOpenDialog(null)}
      />
      <CancelSessionDialog
        sessionId={session.gameSessionId}
        sessionName={session.sessionName}
        open={openDialog === 'cancelSession'}
        onOpenChange={({ open }) => changeDialog('cancelSession', open)}
      />
      <RescheduleDialog
        sessionId={session.gameSessionId}
        timeBlocks={session.scheduleTimeBlocks}
        scheduleDate={session.scheduleDate}
        open={openDialog === 'reschedule'}
        onOpenChange={({ open }) => changeDialog('reschedule', open)}
      />
      <CompleteSessionDialog
        sessionId={session.gameSessionId}
        expectedUpdatedAt={session.updatedAt}
        scenarioName={session.scenario?.name ?? '不明なシナリオ'}
        canReview={!isNil(session.scenario)}
        system={session.scenario?.system}
        scheduleLabel={
          !isNil(session.scheduleDate)
            ? formatDateJst(session.scheduleDate)
            : '日程未定'
        }
        open={openDialog === 'complete'}
        onOpenChange={({ open }) => changeDialog('complete', open)}
      />
    </>
  );
};

export type { SessionActionsProps };
