import { expect } from '@playwright/test';
import { isNil } from 'ramda';

import { AvailabilityPage } from '../pages/availability-page';
import { NotificationsPage } from '../pages/notifications-page';
import { SessionDetailPage } from '../pages/session-detail-page';
import { SessionNewPage } from '../pages/session-new-page';
import { SessionsPage } from '../pages/sessions-page';
import { DAY_MS, toScheduleInput } from './schedule-confirmation';

import type { Page } from '@playwright/test';
import type { AvailabilityTimeBlockInput } from '../../src/app/(main)/sessions/[id]/schedule/availability/interface';

/** 通しの流れの対象のセッション。 */
type JourneySession = { sessionId: string; sessionName: string };

/** now の日本時間の日付から days 日ずらした日の hour 時を ISO 文字列にする。 */
export const tokyoTime = (now: number, days: number, hour: number) => {
  const day = toScheduleInput(
    new Date(now + days * DAY_MS).toISOString(),
  ).slice(0, 10);
  return new Date(
    `${day}T${String(hour).padStart(2, '0')}:00:00+09:00`,
  ).toISOString();
};

/** 画面の「12月7日（土）」の形にする。 */
export const longDateLabel = (iso: string) => {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('ja-JP', {
      ...options,
      timeZone: 'Asia/Tokyo',
    }).format(new Date(iso));
  return `${part({ month: 'long' })}${part({ day: 'numeric' })}（${part({ weekday: 'short' })}）`;
};

/** GMがシナリオを選んで募集を出し、できたセッションの ID を返す。 */
export const publishRecruitment = async (
  gm: Page,
  {
    sessionName,
    scenario,
    visibility,
  }: {
    sessionName: string;
    scenario: { id: string; name: string };
    visibility?: string;
  },
) => {
  const form = new SessionNewPage(gm);
  await form.goto();
  await form.fillMinimum(sessionName, '初心者歓迎の卓です。');
  await form.selectScenario(scenario);
  await form.additionalPlayersInput.fill('1');
  if (!isNil(visibility)) await form.selectVisibility(visibility);
  await form.submit();
  await expect(new SessionDetailPage(gm).pageTitle).toHaveText(sessionName);
  return new URL(gm.url()).pathname.split('/').at(-1) ?? '';
};

/** PLが公開募集を検索して開く。 */
export const openRecruitment = async (
  pl: Page,
  { sessionId, sessionName }: JourneySession,
) => {
  const recruitments = new SessionsPage(pl);
  await recruitments.goto();
  await recruitments.search(sessionName);
  await expect(recruitments.recruitmentCards).toHaveCount(1);
  await recruitments.recruitmentCards.getByRole('link').click();
  await expect(pl).toHaveURL(
    (url) => url.pathname === `/recruitments/${sessionId}`,
  );
  await expect(recruitments.recruitmentApplyHeading).toBeVisible();
  return recruitments;
};

/** GMが詳細から申請管理を開く。 */
export const openApplications = async (gm: Page, sessionId: string) => {
  const detail = new SessionDetailPage(gm);
  await detail.goto(sessionId);
  await detail.clickApplicationsLink();
};

/** スケジュールの提出の画面で、空いている時間を1つ足して保存する。 */
const submitAvailability = async (
  page: Page,
  { startAt, endAt }: AvailabilityTimeBlockInput,
) => {
  const availability = new AvailabilityPage(page);
  await expect(availability.pageTitle).toBeVisible();
  await availability.addTimeBlock(
    toScheduleInput(startAt),
    toScheduleInput(endAt),
  );
  await availability.save();
  await expect(availability.successMessage).toBeVisible();
};

/** PLが承認の通知から開き、空いている時間を出す。 */
export const submitPlayerAvailability = async (
  pl: Page,
  sessionName: string,
  block: AvailabilityTimeBlockInput,
) => {
  const notifications = new NotificationsPage(pl);
  await notifications.goto();
  await notifications.rows
    .filter({ hasText: `「${sessionName}」への参加が承認されました` })
    .getByRole('link')
    .click();
  await submitAvailability(pl, block);
};

/** GMも空いている時間を出し、募集を締め切る。 */
export const submitGmAvailabilityAndClose = async (
  gm: Page,
  sessionId: string,
  block: AvailabilityTimeBlockInput,
) => {
  const detail = new SessionDetailPage(gm);
  await detail.goto(sessionId);
  await detail.clickScheduleLink();
  await submitAvailability(gm, block);
  await detail.goto(sessionId);
  await detail.closeRecruiting();
};

/** 個人の履歴の一覧からセッションを開き、詳細のペインを返す。 */
export const openHistoryDetail = async (
  page: Page,
  { sessionId, sessionName }: JourneySession,
) => {
  const sessions = new SessionsPage(page);
  await sessions.gotoPersonal('history');
  await page
    .getByRole('main')
    .getByRole('link', { name: new RegExp(sessionName) })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(
    (url) => url.pathname === `/sessions/history/${sessionId}`,
  );
  return sessions.detailPane;
};
