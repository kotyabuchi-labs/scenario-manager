/** 要素つきの投稿を開く isolated の case で使う fixture。投稿者・ほかの利用者・運営の3人を作る。 */
export const FEEDBACK_ELEMENT_FIXTURE = 'feedback-element';
export const FEEDBACK_ELEMENT_ROLES = ['creator-only', 'outsider', 'moderator'];

type FeedbackElementCaseDefinition = {
  variant: string;
  operator: string;
  observer?: string;
};

// 台帳と実登録を同時に減らしても、受入済みの条件を削減しない。両方の構成で流す。
export const FEEDBACK_ELEMENT_CASES: Readonly<
  Record<string, FeedbackElementCaseDefinition>
> = {
  // 運営には見える（feedback.element.admin.shown）
  'feedback-element-moderator': {
    variant: 'element-moderator',
    operator: 'moderator',
  },
  // 投稿者とほかの利用者には見えない（feedback.element.access.detail-hidden）
  'feedback-element-hidden': {
    variant: 'element-hidden',
    operator: 'creator-only',
    observer: 'outsider',
  },
};

/** 表にある case の定義を返す。Object の既定の名前（constructor など）を case と取り違えない。 */
export const feedbackElementCase = (caseId: string) =>
  Object.hasOwn(FEEDBACK_ELEMENT_CASES, caseId)
    ? FEEDBACK_ELEMENT_CASES[caseId]
    : undefined;
