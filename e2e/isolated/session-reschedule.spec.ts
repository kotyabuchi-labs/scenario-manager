import { expect } from '@playwright/test';

import { test } from '../fixtures/test';
import {
  candidateTimeBlockLabel,
  scheduleTimeLabel,
  toScheduleInput,
} from '../helpers/schedule-confirmation';
import { AvailabilityPage } from '../pages/availability-page';
import { ScheduleConfirmPage } from '../pages/schedule-confirm-page';
import { SessionDetailPage } from '../pages/session-detail-page';

import type { Page } from '@playwright/test';
import type { AvailabilityTimeBlockInput } from '../../src/app/(main)/sessions/[id]/schedule/availability/interface';

test.use({ timezoneId: 'Asia/Tokyo' });

const DAY_MS = 24 * 60 * 60_000;
const monthDayFormat = new Intl.DateTimeFormat('ja-JP', {
  month: 'long',
  day: 'numeric',
  timeZone: 'Asia/Tokyo',
});

test(
  '日程の再調整を始めると、参加者は前のスケジュールから直せ、主催者は出し直した時間で確定し直せる',
  {
    tag: [
      '@case:session-reschedule-persist',
      '@variant:reschedule',
      '@binding:main',
    ],
  },
  async ({ sessionFixture, asActor }) => {
    const { sessionId, timeBlock } = sessionFixture;
    const creatorPage = await (await asActor('creator-only')).newPage();
    const playerPage = await (await asActor('confirmed-player')).newPage();
    const detail = new SessionDetailPage(creatorPage);
    const confirm = new ScheduleConfirmPage(creatorPage);
    const detailPath = `/sessions/${sessionId}`;
    const confirmRecommendation = async (block: AvailabilityTimeBlockInput) => {
      await confirm.goto(sessionId);
      // 確定した日程が無い状態で開く
      await expect(confirm.emptyConfirmedMessage.first()).toBeAttached();
      await confirm.expectRecommendations([block]);
      await confirm.selectFirstRecommendation();
      await confirm.confirm();
      await expect(confirm.successMessage).toBeVisible();
      await detail.goto(sessionId);
      for (const text of [
        monthDayFormat.format(new Date(block.startAt)),
        scheduleTimeLabel(block, false),
      ]) {
        await expect(
          creatorPage
            .getByRole('definition')
            // 日付をまたぐ時間には「1/3(日)」のかっこが入る
            .filter({
              hasText: new RegExp(
                `^${text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}`,
              ),
              visible: true,
            }),
        ).toHaveCount(1);
      }
    };

    await confirmRecommendation(timeBlock);
    // 日程が決まっている間は、提出画面を開けない
    await playerPage.goto(`${detailPath}/schedule/availability`);
    await expect(playerPage).toHaveURL(
      ({ pathname }) => pathname === detailPath,
    );

    await test.step('再調整を始めると、確定した日程が無くなり、日程を決める操作に戻る', async () => {
      await detail.reschedule('体調不良のため、別の日に変更させてください');
      await expect(
        creatorPage.getByText('日程の再調整を始めました', { exact: true }),
      ).toBeVisible();
      await detail.goto(sessionId);
      await expect(
        creatorPage
          .getByRole('link', { name: '日程を確定する', exact: true })
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
      await expect(
        creatorPage.getByText('確定日程を編集', { exact: true }),
      ).toHaveCount(0);
    });

    const revised = {
      startAt: new Date(Date.parse(timeBlock.startAt) + DAY_MS).toISOString(),
      endAt: new Date(Date.parse(timeBlock.endAt) + DAY_MS).toISOString(),
    };
    // 候補は GM と参加者の全員が空いている時間から作られるので、2人とも翌日に直す
    const resubmit = async (page: Page) => {
      const submit = new AvailabilityPage(page);
      const removeButton = (block: AvailabilityTimeBlockInput) =>
        submit.myTimeBlockRows.getByRole('button', {
          name: `${candidateTimeBlockLabel(block).replace('〜', 'から')}を削除`,
          exact: true,
        });

      await submit.goto(sessionId);
      await expect(
        page.getByText(
          '日程の再調整中です。参加できる日時に変更があれば、直して保存してください',
          { exact: true },
        ),
      ).toBeVisible();
      await expect(submit.submissionStatus).toHaveText(/に提出済み$/);
      await expect(submit.myTimeBlockRows).toHaveCount(1);
      await submit.waitForReady();
      await removeButton(timeBlock).click();
      await expect(submit.myTimeBlockRows).toHaveCount(0);
      await submit.addTimeBlock(
        toScheduleInput(revised.startAt),
        toScheduleInput(revised.endAt),
      );
      await expect(submit.myTimeBlockRows).toHaveCount(1);
      await submit.save();
      await expect(submit.successMessage).toBeVisible();
      await page.reload();
      await expect(removeButton(revised)).toBeVisible();
    };
    await test.step('提出画面には前の時間帯が残り、直して保存できる', async () => {
      await resubmit(playerPage);
      await resubmit(await (await asActor('keeper-only')).newPage());
    });

    await test.step('主催者の候補は出し直したスケジュールから作られ、確定し直せる', async () => {
      await confirmRecommendation(revised);
    });
  },
);
