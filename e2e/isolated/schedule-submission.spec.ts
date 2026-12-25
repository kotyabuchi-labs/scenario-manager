import { expect } from '@playwright/test';

import { test } from '../fixtures/test';
import {
  candidateTimeBlockLabel,
  scheduleMonthDay,
  toScheduleInput,
} from '../helpers/schedule-confirmation';
import { AvailabilityPage } from '../pages/availability-page';
import { ScheduleConfirmPage } from '../pages/schedule-confirm-page';
import { SessionsPage } from '../pages/sessions-page';

test.use({ timezoneId: 'Asia/Tokyo' });

/** 「3月1日」の形の、日本時間の日付。 */
const toMonthDay = (iso: string) => {
  const { month, day } = scheduleMonthDay(iso);
  return `${month}月${day}日`;
};

const HOUR_MS = 60 * 60_000;

test(
  '参加者が保存したスケジュールは、開き直した提出画面と、主催者の確定画面に使われる',
  {
    tag: ['@case:schedule-submit-persist', '@variant:submit', '@binding:main'],
  },
  async ({ sessionFixture, asActor }) => {
    const { sessionId, timeBlock } = sessionFixture;
    const playerPage = await (await asActor('confirmed-player')).newPage();
    const creatorPage = await (await asActor('creator-only')).newPage();
    const submit = new AvailabilityPage(playerPage);
    const confirm = new ScheduleConfirmPage(creatorPage);
    const list = new SessionsPage(playerPage);
    const card = list.upcomingCard(
      '日程調整・募集中',
      `E2E session ${sessionId}`,
    );
    const calendarDay = creatorPage.getByRole('button', {
      name: new RegExp(`${toMonthDay(timeBlock.startAt)} .*必須参加者`),
    });
    /** 読み直さずに一覧へ移る。スマホの提出画面には下のナビが無いので、詳細に戻ってから移る */
    const openList = async () => {
      await submit.backLink.click();
      await expect(playerPage).toHaveURL(
        ({ pathname }) => pathname === `/sessions/${sessionId}`,
      );
      await list.openPersonalFromMenu();
    };
    const saveAndReload = async () => {
      await submit.save();
      await expect(submit.successMessage).toBeVisible();
      await playerPage.reload();
    };

    await submit.goto(sessionId);
    await confirm.goto(sessionId);
    await expect(submit.myTimeBlockRows).toHaveCount(1);
    await expect(submit.submissionStatus).toHaveText(/に提出済み$/);
    await expect(
      creatorPage.getByText('スケジュールの提出 3 / 3人'),
    ).toBeVisible();
    await expect(calendarDay).toHaveAccessibleName(/必須参加者2\/2人/);
    await confirm.expectRecommendations([timeBlock]);

    await test.step('すべて消して保存すると、どちらの画面でも未提出になる', async () => {
      await submit.myTimeBlockRows
        .getByRole('button', { name: /を削除$/ })
        .click();
      await saveAndReload();
      await expect(submit.submissionStatus).toHaveText('未提出');
      await expect(submit.emptyScheduleMessage).toBeVisible();

      await confirm.goto(sessionId);
      await expect(
        creatorPage.getByText(
          /スケジュールの提出 2 \/ 3人（[^、]+さんが未提出）/,
        ),
      ).toBeVisible();
      await confirm.advanceCalendarFromThisMonth(timeBlock.startAt);
      await expect(calendarDay).toHaveAccessibleName(/必須参加者1\/2人/);
      await confirm.expectRecommendations([]);
    });

    await test.step('一覧のカードの「スケジュールを提出」から、提出画面を開く', async () => {
      await openList();
      await expect(card.getByText('スケジュールを提出')).toBeVisible();
      await card.getByRole('link').click();
      await playerPage
        .getByRole('link', { name: 'スケジュールを提出', exact: true })
        .filter({ visible: true })
        .first()
        .click();
      await expect(submit.submissionStatus).toHaveText('未提出');
    });

    await test.step('保存した時間帯だけが残り、主催者の候補に使われる', async () => {
      // 主催者と GM が空いている2時間のうち、前半の1時間だけを提出する
      const submitted = {
        startAt: timeBlock.startAt,
        endAt: new Date(Date.parse(timeBlock.startAt) + HOUR_MS).toISOString(),
      };
      await expect(submit.startInput).not.toHaveValue('');
      await submit.addTimeBlock(
        toScheduleInput(submitted.startAt),
        toScheduleInput(submitted.endAt),
      );
      await expect(submit.myTimeBlockRows).toHaveCount(1);
      await submit.save();
      await expect(submit.successMessage).toBeVisible();
      await openList();
      await expect(card.getByText('詳細を見る')).toBeVisible();
      await expect(card.getByText('スケジュールを提出')).toHaveCount(0);

      await submit.goto(sessionId);
      await expect(submit.myTimeBlockRows).toHaveCount(1);
      await expect(
        submit.myTimeBlockRows.getByRole('button', {
          name: `${candidateTimeBlockLabel(submitted).replace('〜', 'から')}を削除`,
          exact: true,
        }),
      ).toBeVisible();
      await expect(submit.submissionStatus).toHaveText(
        `${toMonthDay(new Date().toISOString())}に提出済み`,
      );

      await confirm.goto(sessionId);
      await expect(
        creatorPage.getByText('スケジュールの提出 3 / 3人'),
      ).toBeVisible();
      await expect(calendarDay).toHaveAccessibleName(/必須参加者2\/2人/);
      await confirm.expectRecommendations([submitted]);
    });
  },
);
