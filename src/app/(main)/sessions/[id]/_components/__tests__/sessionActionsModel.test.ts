import { describe, expect, it } from 'vitest';

import {
  getAvailableSessionActions,
  getSessionActionGroups,
} from '../sessionActionsModel';

import { SchedulePhases, SessionPhases } from '@/db/enum';

describe('sessionActionsModel', () => {
  describe('getAvailableSessionActions', () => {
    it('manager + RECRUITING で募集を締め切るを主CTAとして返す', () => {
      const actions = getAvailableSessionActions(
        SessionPhases.RECRUITING.value,
        SchedulePhases.ADJUSTING.value,
        'manager',
        undefined,
        'session-1',
      );

      expect(actions.map((action) => action.id)).toEqual([
        'close-recruiting',
        'schedule',
        'cancel-session',
      ]);
      expect(
        actions.find((action) => action.id === 'close-recruiting'),
      ).toMatchObject({
        placement: 'primary',
        type: 'button',
        label: '募集を締め切る',
        dialog: 'closeRecruiting',
      });
    });

    it('manager + PREPARATION + ADJUSTING で日程確定を主CTAとして返す', () => {
      const actions = getAvailableSessionActions(
        SessionPhases.PREPARATION.value,
        SchedulePhases.ADJUSTING.value,
        'manager',
        undefined,
        'session-1',
      );

      expect(actions.map((action) => action.id)).toEqual([
        'schedule-summary',
        'schedule',
        'reopen-recruiting',
        'cancel-session',
      ]);
      expect(actions[0]?.label).toBe('日程を確定する');
      expect(actions[0]?.href).toBe('/sessions/session-1/schedule/confirm');
      expect(actions[1]?.href).toBe(
        '/sessions/session-1/schedule/availability',
      );
    });

    it('manager + PREPARATION + CONFIRMED で確定日程編集を主CTAとして返し、スケジュール提出導線は表示しない', () => {
      const actions = getAvailableSessionActions(
        SessionPhases.PREPARATION.value,
        SchedulePhases.CONFIRMED.value,
        'manager',
        undefined,
        'session-1',
      );

      expect(actions.map((action) => action.id)).toEqual([
        'schedule',
        'reopen-recruiting',
        'reschedule',
        'cancel-session',
      ]);
      expect(actions[0]).toMatchObject({
        placement: 'primary',
        label: '確定日程を編集',
        href: '/sessions/session-1/schedule/confirm',
      });
      expect(
        actions.find(
          (action) =>
            action.id === 'schedule' && action.placement === 'secondary',
        ),
      ).toBeUndefined();
    });

    it('participant(CONFIRMED) + ADJUSTING でスケジュール提出と辞退を返す', () => {
      const actions = getAvailableSessionActions(
        SessionPhases.RECRUITING.value,
        SchedulePhases.ADJUSTING.value,
        'participant',
        'CONFIRMED',
        'session-1',
      );

      expect(actions.map((action) => action.id)).toEqual([
        'schedule-respond',
        'withdraw',
      ]);
      const groups = getSessionActionGroups(actions);
      expect(groups.phaseActions).toEqual([]);
      expect(groups.menuActions).toEqual([]);
      expect(groups.cardActions).toEqual(actions);
      expect(actions[0]?.variant).toBe('primary');
      expect(actions[1]?.variant).toBe('danger');
      expect(actions[0]?.label).toBe('スケジュールを提出');
      expect(actions[0]?.href).toBe(
        '/sessions/session-1/schedule/availability',
      );
    });

    it('スケジュール提出済みなら提出導線ラベルを更新にする', () => {
      const managerActions = getAvailableSessionActions(
        SessionPhases.PREPARATION.value,
        SchedulePhases.ADJUSTING.value,
        'manager',
        undefined,
        'session-1',
        true,
      );
      const participantActions = getAvailableSessionActions(
        SessionPhases.RECRUITING.value,
        SchedulePhases.ADJUSTING.value,
        'participant',
        'CONFIRMED',
        'session-1',
        true,
      );

      const managerAvailabilityAction = managerActions.find(
        (action) =>
          action.id === 'schedule' && action.placement === 'secondary',
      );

      expect(managerAvailabilityAction?.label).toBe('スケジュールを更新');
      expect(participantActions[0]?.label).toBe('スケジュールを更新');
      expect(participantActions[0]?.variant).toBe('secondary');
    });

    it('COMPLETED/CANCELLED では操作を返さない', () => {
      const completed = getAvailableSessionActions(
        SessionPhases.COMPLETED.value,
        SchedulePhases.CONFIRMED.value,
        'manager',
        undefined,
        'session-1',
      );
      const cancelled = getAvailableSessionActions(
        SessionPhases.CANCELLED.value,
        SchedulePhases.ADJUSTING.value,
        'guest',
        undefined,
        'session-1',
      );

      expect(completed).toEqual([]);
      expect(cancelled).toEqual([]);
    });
  });

  describe('getSessionActionGroups', () => {
    it('フェーズ操作とその他メニューの操作を分離し、申請管理を重複表示しない', () => {
      const actions = getAvailableSessionActions(
        SessionPhases.RECRUITING.value,
        SchedulePhases.ADJUSTING.value,
        'manager',
        undefined,
        'session-1',
      );

      const groups = getSessionActionGroups(actions);

      expect(groups.phaseActions.map((action) => action.id)).toEqual([
        'close-recruiting',
      ]);
      expect(groups.menuActions.map((action) => action.id)).toEqual([
        'schedule',
        'cancel-session',
      ]);
      expect(groups.menuActions[0]).toMatchObject({
        label: 'スケジュールを提出',
        href: '/sessions/session-1/schedule/availability',
      });
    });

    it('日程確定と完了操作もフェーズ側に置く', () => {
      const preparation = getSessionActionGroups(
        getAvailableSessionActions(
          SessionPhases.PREPARATION.value,
          SchedulePhases.ADJUSTING.value,
          'manager',
          undefined,
          'session-1',
        ),
      );
      const confirmed = getSessionActionGroups(
        getAvailableSessionActions(
          SessionPhases.PREPARATION.value,
          SchedulePhases.CONFIRMED.value,
          'manager',
          undefined,
          'session-1',
        ),
      );
      const inProgress = getSessionActionGroups(
        getAvailableSessionActions(
          SessionPhases.IN_PROGRESS.value,
          SchedulePhases.CONFIRMED.value,
          'manager',
          undefined,
          'session-1',
        ),
      );

      expect(preparation.phaseActions.map((action) => action.id)).toEqual([
        'schedule-summary',
      ]);
      expect(confirmed.phaseActions).toEqual([
        expect.objectContaining({ label: '確定日程を編集' }),
      ]);
      expect(confirmed.menuActions).toEqual([
        expect.objectContaining({ id: 'reopen-recruiting' }),
        expect.objectContaining({ label: '日程を再調整する' }),
        expect.objectContaining({ label: 'セッションを取り消す' }),
      ]);
      expect(inProgress.phaseActions.map((action) => action.id)).toEqual([
        'complete',
      ]);
    });
  });
});
