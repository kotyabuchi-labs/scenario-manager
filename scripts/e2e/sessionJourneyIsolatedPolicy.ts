/** セッションの募集から完了・中止までと、初めての利用者の登録から申請までを通す isolated の case の fixture。GM と、参加するプレイヤーの2人を作る。 */
export const SESSION_JOURNEY_FIXTURE = 'session-journey';
export const SESSION_JOURNEY_ROLES = ['creator-only', 'applicant'];

/** プレイヤーを未登録の状態から始める case。画面から登録した利用者とお気に入りの行が増える。 */
export const SESSION_JOURNEY_NEWCOMER_CASE = 'session-journey-newcomer';

/** 台帳と実登録を同時に減らしても、受入済みの条件を削減しない。どれも両方の構成で流す。 */
export const SESSION_JOURNEY_CASES = [
  {
    caseId: 'session-journey',
    variant: 'complete',
    operator: 'creator-only',
    observer: 'applicant',
  },
  {
    caseId: 'session-journey-cancelled',
    variant: 'cancelled',
    operator: 'creator-only',
    observer: 'applicant',
  },
  {
    caseId: SESSION_JOURNEY_NEWCOMER_CASE,
    variant: 'newcomer',
    operator: 'applicant',
    observer: 'creator-only',
  },
  {
    caseId: 'session-journey-link-only',
    variant: 'link-only',
    operator: 'creator-only',
    observer: 'applicant',
  },
];

export const sessionJourneyCase = (caseId: string) =>
  SESSION_JOURNEY_CASES.find((definition) => definition.caseId === caseId);
