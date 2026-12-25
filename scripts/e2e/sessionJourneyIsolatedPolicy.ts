/** セッションの募集から完了までを通す isolated の case の fixture。GM と、参加するプレイヤーの2人を作る。 */
export const SESSION_JOURNEY_FIXTURE = 'session-journey';
export const SESSION_JOURNEY_ROLES = ['creator-only', 'applicant'];

/** 台帳と実登録を同時に減らしても、受入済みの条件を削減しない。両方の構成で流す。 */
export const SESSION_JOURNEY_CASE = {
  caseId: 'session-journey',
  variant: 'complete',
  operator: 'creator-only',
  observer: 'applicant',
};
