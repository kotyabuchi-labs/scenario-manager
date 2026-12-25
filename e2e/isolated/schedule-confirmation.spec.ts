import { expect } from '@playwright/test';

import { DESKTOP_DEVICE, MOBILE_DEVICE } from '../devices';
import { test } from '../fixtures/test';
import {
  buildScheduleBlocks,
  expectDetailSchedule,
  expectPersistedSchedule,
  readScheduleSnapshot,
  toScheduleInput,
} from '../helpers/schedule-confirmation';
import { ScheduleConfirmPage } from '../pages/schedule-confirm-page';
import { SessionsPage } from '../pages/sessions-page';

import type {
  CalendarAvailabilityData,
  CalendarData,
} from '../../src/app/(main)/sessions/interface';

test.use({ timezoneId: 'Asia/Tokyo' });

for (const variant of ['creator-only', 'keeper-only'] as const) {
  test(
    `${variant}が複数枠を確定して全置換し、別参加者が再表示する`,
    {
      tag: [
        '@case:schedule-confirm-persist',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ sessionFixture, actors, asActor }) => {
      const { sessionId } = sessionFixture;
      const operator = actors[variant];
      const observer = actors['confirmed-player'];
      const operatorContext = await asActor(variant);
      const observerContext = await asActor('confirmed-player');
      const operatorPage = await operatorContext.newPage();
      const observerPage = await observerContext.newPage();
      const confirm = new ScheduleConfirmPage(operatorPage);
      const list = new SessionsPage(operatorPage);
      const cardIn = (section: '参加予定' | '日程調整・募集中') =>
        list.upcomingCard(section, `E2E session ${sessionId}`);
      const initial = await readScheduleSnapshot(operator.client, sessionId);
      expect(initial.session).toMatchObject({
        created_by_id: sessionFixture.creatorId,
        keeper_id: sessionFixture.keeperId,
        session_phase: 'PREPARATION',
        schedule_phase: 'ADJUSTING',
      });
      expect(initial.blocks).toEqual([]);

      const localStart = toScheduleInput(sessionFixture.timeBlock.startAt);
      const calendarRequest = {
        params: { year: localStart.slice(0, 4), month: localStart.slice(5, 7) },
        maxRedirects: 0,
      };
      const available = await operatorContext.request.get(
        '/api/sessions/calendar/availability',
        calendarRequest,
      );
      expect(available.status()).toBe(200);
      expect(available.headers()['cache-control']).toBe('private, no-store');
      const availability: CalendarAvailabilityData = await available.json();
      expect(
        availability.blocks.map(
          ({ gameSessionId, sessionName, startAt, endAt }) => ({
            gameSessionId,
            sessionName,
            startAt: new Date(startAt).toISOString(),
            endAt: new Date(endAt).toISOString(),
          }),
        ),
      ).toEqual([
        {
          gameSessionId: sessionId,
          sessionName: `E2E session ${sessionId}`,
          ...sessionFixture.timeBlock,
        },
      ]);

      const first = buildScheduleBlocks(
        sessionFixture.timeBlock.startAt,
        [0, 1],
      );
      const replacement = buildScheduleBlocks(
        sessionFixture.timeBlock.startAt,
        [2, 3],
      );
      let previousIds: string[] = [];
      // 各登録がデスクトップとモバイルの両方で、表示された操作バーから保存する。
      const steps = [
        {
          blocks: first,
          viewport: DESKTOP_DEVICE.viewport,
          view: 'desktop',
        },
        {
          blocks: replacement,
          viewport: MOBILE_DEVICE.viewport,
          view: 'mobile',
        },
      ] as const;
      for (const { blocks, viewport, view } of steps) {
        await operatorPage.setViewportSize(viewport);
        const isFirst = previousIds.length === 0;
        if (isFirst) {
          await list.gotoPersonal('upcoming');
          await expect(cardIn('日程調整・募集中')).toHaveCount(1);
          await expect(cardIn('参加予定')).toHaveCount(0);
          await cardIn('日程調整・募集中').getByRole('link').click();
          await operatorPage
            .getByRole('link', { name: '日程を確定する', exact: true })
            .filter({ visible: true })
            .first()
            .click();
        } else {
          await confirm.goto(sessionId);
        }
        await expect(confirm.pageTitle).toBeVisible();
        if (!isFirst) {
          await confirm.expectCandidates(first);
          await confirm.removeAllTimeBlocks();
        }
        for (const block of blocks) await confirm.addTimeBlock(block);
        await confirm.expectCandidates(blocks);
        await confirm.confirm(view);
        await expect(confirm.successMessage).toBeVisible();
        if (isFirst) {
          // 読み直さずに一覧へ移っても、カードは日程の決まった区画に移っている
          await list.openPersonalFromMenu();
          await expect(cardIn('参加予定')).toHaveCount(1);
          await expect(cardIn('日程調整・募集中')).toHaveCount(0);
        }
        await confirm.goto(sessionId);
        await confirm.expectCandidates(blocks);

        const saved = await expectPersistedSchedule(
          operator.client,
          sessionId,
          blocks,
          operator.identity.appUserId,
        );
        expect(await readScheduleSnapshot(observer.client, sessionId)).toEqual(
          saved,
        );
        expect(
          saved.blocks.some((block) =>
            previousIds.includes(block.game_schedule_time_block_id),
          ),
        ).toBe(false);
        if (isFirst) {
          // 初回の枠は表示月の月初以降に始まる。月をまたぐ場合は翌月に開始する枠を照合から外す。
          const displayMonth = localStart.slice(0, 7);
          const startsInDisplayMonth = (startAt: string) =>
            toScheduleInput(startAt).slice(0, 7) === displayMonth;
          const expectedBlocks = saved.blocks
            .filter(({ start_at }) => startsInDisplayMonth(start_at))
            .map(({ start_at, end_at }) => ({
              startAt: start_at,
              endAt: end_at,
            }));
          expect(expectedBlocks.length).toBeGreaterThan(0);
          const response = await operatorContext.request.get(
            '/api/sessions/calendar',
            calendarRequest,
          );
          expect(response.status()).toBe(200);
          expect(response.headers()['cache-control']).toBe('private, no-store');
          const calendar: CalendarData = await response.json();
          expect(
            calendar.sessions.map(
              ({ gameSessionId, schedulePhase, scheduleTimeBlocks }) => ({
                gameSessionId,
                schedulePhase,
                blocks: scheduleTimeBlocks
                  .filter(({ startAt }) => startsInDisplayMonth(startAt))
                  .map(({ startAt, endAt }) => ({
                    startAt: new Date(startAt).toISOString(),
                    endAt: new Date(endAt).toISOString(),
                  })),
              }),
            ),
          ).toEqual([
            {
              gameSessionId: sessionId,
              schedulePhase: 'CONFIRMED',
              blocks: expectedBlocks,
            },
          ]);
        }
        previousIds = saved.blocks.map(
          (block) => block.game_schedule_time_block_id,
        );
        await expectDetailSchedule(operatorPage, sessionId, blocks);
        // 日程の調整中の操作（日程を確定する）でなく、確定済みの操作に変わる
        await expect(
          operatorPage
            .getByRole('link', { name: '確定日程を編集', exact: true })
            .filter({ visible: true }),
        ).toBeVisible();
        await expect(
          operatorPage.getByText('日程を確定する', { exact: true }),
        ).toHaveCount(0);
        await expectDetailSchedule(observerPage, sessionId, blocks);
      }
    },
  );
}
