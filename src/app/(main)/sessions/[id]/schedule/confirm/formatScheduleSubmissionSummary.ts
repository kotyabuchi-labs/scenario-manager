import { isNil } from 'ramda';

import type { ScheduleMember } from '../availability/interface';

/** スケジュールの提出人数と未提出者をページ見出し用に整形する。 */
export const formatScheduleSubmissionSummary = (
  members: readonly ScheduleMember[],
): string => {
  const unsubmitted = members.filter(({ hasSubmitted }) => !hasSubmitted);
  const summary = `スケジュールの提出 ${members.length - unsubmitted.length} / ${members.length}人`;
  const [first, second] = unsubmitted;

  if (isNil(first)) {
    return summary;
  }

  if (unsubmitted.length >= 3) {
    return `${summary}（${first.userName}さんほか${unsubmitted.length - 1}人が未提出）`;
  }

  const names = isNil(second)
    ? `${first.userName}さん`
    : `${first.userName}さん、${second.userName}さん`;
  return `${summary}（${names}が未提出）`;
};
