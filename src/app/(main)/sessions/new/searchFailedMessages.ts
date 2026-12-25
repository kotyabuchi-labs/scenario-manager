const RETRY_LATER = '時間をおいて再度お試しください';

// 見出しの文は requirements-sessions-new.md の 7、再試行の案内は requirements-common.md に従う
/** 利用者を確認できなかったときは、このあとにその理由を続ける */
export const MEMBER_SEARCH_FAILED = '利用者を検索できませんでした';
export const SCENARIO_SEARCH_FAILED = 'シナリオを検索できませんでした';

export const MEMBER_SEARCH_FAILED_MESSAGE = `${MEMBER_SEARCH_FAILED}。${RETRY_LATER}`;
export const SCENARIO_SEARCH_FAILED_MESSAGE = `${SCENARIO_SEARCH_FAILED}。${RETRY_LATER}`;
export const SMART_FILTER_FAILED_MESSAGE = `スマートフィルタの条件を確認できませんでした。${RETRY_LATER}`;
