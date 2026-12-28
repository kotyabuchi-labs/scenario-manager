import { isEndedPhase } from '../../sessionPhase';

import { SchedulePhases, SessionPhases } from '@/db/enum';

import type { Route } from 'next';
import type { UserRole } from '../../interface';
import type { SessionPhase } from '../../sessionPhase';

type SessionActionPlacement = 'primary' | 'secondary' | 'menu' | 'card';
type SessionActionType = 'button' | 'link';
type SessionActionIcon =
  | 'calendar'
  | 'check-circle'
  | 'prohibit'
  | 'sign-out'
  | 'user-plus'
  | 'megaphone'
  | 'x-circle';

type SessionActionDescriptor = {
  id: string;
  placement: SessionActionPlacement;
  type: SessionActionType;
  label: string;
  icon: SessionActionIcon;
  variant: 'primary' | 'danger' | 'secondary';
  dialog?:
    | 'participate'
    | 'withdraw'
    | 'cancelApplication'
    | 'cancelSession'
    | 'complete'
    | 'closeRecruiting'
    | 'reopenRecruiting'
    | 'reschedule';
  href?: Route<string>;
};

type SessionActionGroups = {
  phaseActions: SessionActionDescriptor[];
  menuActions: SessionActionDescriptor[];
  cardActions: SessionActionDescriptor[];
};

const getManagerActions = (
  phase: string,
  schedulePhase: string,
  sessionId: string,
  hasAvailabilitySubmission: boolean,
  isConfirmedParticipant: boolean,
): SessionActionDescriptor[] => {
  const actions: SessionActionDescriptor[] = [];
  const availabilityActionLabel = hasAvailabilitySubmission
    ? 'スケジュールを更新'
    : 'スケジュールを提出';

  if (phase === SessionPhases.RECRUITING.value) {
    actions.push({
      id: 'close-recruiting',
      placement: 'primary',
      type: 'button',
      label: '募集を締め切る',
      icon: 'check-circle',
      variant: 'primary',
      dialog: 'closeRecruiting',
    });
    actions.push({
      id: 'schedule',
      placement: 'secondary',
      type: 'link',
      label: availabilityActionLabel,
      icon: 'calendar',
      variant: 'secondary',
      href: `/sessions/${sessionId}/schedule/availability` as Route,
    });
  }

  if (phase === SessionPhases.PREPARATION.value) {
    if (schedulePhase === SchedulePhases.ADJUSTING.value) {
      actions.push({
        id: 'schedule-summary',
        placement: 'primary',
        type: 'link',
        label: '日程を確定する',
        icon: 'calendar',
        variant: 'primary',
        href: `/sessions/${sessionId}/schedule/confirm` as Route,
      });
    } else {
      actions.push({
        id: 'schedule',
        placement: 'primary',
        type: 'link',
        label: '確定日程を編集',
        icon: 'calendar',
        variant: 'primary',
        href: `/sessions/${sessionId}/schedule/confirm` as Route,
      });
    }

    if (schedulePhase === SchedulePhases.ADJUSTING.value) {
      actions.push({
        id: 'schedule',
        placement: 'secondary',
        type: 'link',
        label: availabilityActionLabel,
        icon: 'calendar',
        variant: 'secondary',
        href: `/sessions/${sessionId}/schedule/availability` as Route,
      });
    }

    actions.push({
      id: 'reopen-recruiting',
      placement: 'menu',
      type: 'button',
      label: '募集を再開する',
      icon: 'megaphone',
      variant: 'secondary',
      dialog: 'reopenRecruiting',
    });
  }

  if (phase === SessionPhases.IN_PROGRESS.value) {
    actions.push({
      id: 'complete',
      placement: 'primary',
      type: 'button',
      label: 'セッションを完了にする',
      icon: 'check-circle',
      variant: 'primary',
      dialog: 'complete',
    });
  }

  if (schedulePhase === SchedulePhases.CONFIRMED.value) {
    actions.push({
      id: 'reschedule',
      placement: 'menu',
      type: 'button',
      label: '日程を再調整する',
      icon: 'calendar',
      variant: 'secondary',
      dialog: 'reschedule',
    });
  }

  if (isConfirmedParticipant) {
    actions.push({
      id: 'withdraw',
      placement: 'menu',
      type: 'button',
      label: '辞退する',
      icon: 'sign-out',
      variant: 'danger',
      dialog: 'withdraw',
    });
  }

  actions.push({
    id: 'cancel-session',
    placement: 'menu',
    type: 'button',
    label: 'セッションを取り消す',
    icon: 'prohibit',
    variant: 'danger',
    dialog: 'cancelSession',
  });

  return actions;
};

const getParticipantActions = (
  phase: string,
  schedulePhase: string,
  participantStatus: string | undefined,
  sessionId: string,
  hasAvailabilitySubmission: boolean,
): SessionActionDescriptor[] => {
  const actions: SessionActionDescriptor[] = [];
  const availabilityActionLabel = hasAvailabilitySubmission
    ? 'スケジュールを更新'
    : 'スケジュールを提出';

  if (participantStatus === 'PENDING') {
    actions.push({
      id: 'cancel-application',
      placement: 'card',
      type: 'button',
      label: '申請取り消し',
      icon: 'x-circle',
      variant: 'danger',
      dialog: 'cancelApplication',
    });
  } else if (participantStatus === 'CONFIRMED') {
    if (
      schedulePhase === SchedulePhases.ADJUSTING.value &&
      phase !== SessionPhases.IN_PROGRESS.value
    ) {
      actions.push({
        id: 'schedule-respond',
        placement: 'card',
        type: 'link',
        label: availabilityActionLabel,
        icon: 'calendar',
        variant: hasAvailabilitySubmission ? 'secondary' : 'primary',
        href: `/sessions/${sessionId}/schedule/availability` as Route,
      });
    }

    actions.push({
      id: 'withdraw',
      placement: 'card',
      type: 'button',
      label: '辞退する',
      icon: 'sign-out',
      variant: 'danger',
      dialog: 'withdraw',
    });
  }

  return actions;
};

const getGuestActions = (phase: string): SessionActionDescriptor[] => {
  if (phase === SessionPhases.RECRUITING.value) {
    return [
      {
        id: 'participate',
        placement: 'card',
        type: 'button',
        label: '参加申請',
        icon: 'user-plus',
        variant: 'primary',
        dialog: 'participate',
      },
    ];
  }

  return [];
};

const getAvailableSessionActions = (
  phase: SessionPhase,
  schedulePhase: string,
  role: UserRole,
  participantStatus?: string,
  sessionId?: string,
  hasAvailabilitySubmission = false,
  isConfirmedParticipant = false,
): SessionActionDescriptor[] => {
  if (isEndedPhase(phase)) return [];

  switch (role) {
    case 'manager':
      return getManagerActions(
        phase,
        schedulePhase,
        sessionId ?? '',
        hasAvailabilitySubmission,
        isConfirmedParticipant,
      );
    case 'participant':
      return getParticipantActions(
        phase,
        schedulePhase,
        participantStatus,
        sessionId ?? '',
        hasAvailabilitySubmission,
      );
    case 'guest':
      return getGuestActions(phase);
    default:
      return [];
  }
};

const getSessionActionGroups = (
  actions: SessionActionDescriptor[],
): SessionActionGroups => {
  return {
    phaseActions: actions.filter((action) => action.placement === 'primary'),
    menuActions: actions.filter(
      ({ placement }) => placement === 'secondary' || placement === 'menu',
    ),
    cardActions: actions.filter(({ placement }) => placement === 'card'),
  };
};

export { getAvailableSessionActions, getSessionActionGroups };
export type { SessionActionDescriptor, SessionActionGroups };
