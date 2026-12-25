import { isNil } from 'ramda';

import type { FixtureActor } from '../../e2e/fixtures/fixtureSchema';

/** ログインする actor の組。全 case で同じ。 */
export const SCENARIO_SEARCH_USER_KINDS = [
  'creator-only',
  'keeper-only',
  'confirmed-player',
  'outsider',
] as const satisfies readonly FixtureActor['kind'][];

// 台帳と実登録を同時に減らしても、受入済みの条件を削減しない。variant ごとに検索する actor を書く。
export const SCENARIO_SEARCH_CASES: Readonly<
  Record<string, Readonly<Record<string, FixtureActor['kind']>>>
> = {
  'scenario-search-names': { anonymous: 'anonymous' },
  'scenario-search-words': { anonymous: 'anonymous' },
  'scenario-search-selections': { anonymous: 'anonymous' },
  'scenario-search-exclusions': { 'confirmed-player': 'confirmed-player' },
  'scenario-search-ranges': { anonymous: 'anonymous' },
  'scenario-search-order': { anonymous: 'anonymous' },
  'scenario-search-categories': { 'confirmed-player': 'confirmed-player' },
  'scenario-search-category-counts': { 'confirmed-player': 'confirmed-player' },
  'scenario-search-category-guest': { anonymous: 'anonymous' },
  'scenario-search-category-own': { 'confirmed-player': 'confirmed-player' },
  'scenario-search-public': {
    anonymous: 'anonymous',
    'creator-only': 'creator-only',
    outsider: 'outsider',
  },
  'scenario-detail-sessions': {
    anonymous: 'anonymous',
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
    'confirmed-player': 'confirmed-player',
    outsider: 'outsider',
  },
  'scenario-detail-played-count': {
    anonymous: 'anonymous',
    'confirmed-player': 'confirmed-player',
  },
  'scenario-preference-guest-read': { anonymous: 'anonymous' },
  'scenario-preference-others': { outsider: 'outsider' },
  'scenario-preference-single': { 'confirmed-player': 'confirmed-player' },
  'scenario-preference-scenario-deleted': {
    'confirmed-player': 'confirmed-player',
  },
  'scenario-preference-user-deleted': {
    'confirmed-player': 'confirmed-player',
  },
  'scenario-review-read': { anonymous: 'anonymous' },
  'scenario-review-sort': { anonymous: 'anonymous' },
  'scenario-review-guest': { anonymous: 'anonymous' },
  'scenario-review-others': { outsider: 'outsider' },
  'scenario-review-single': { 'confirmed-player': 'confirmed-player' },
  'scenario-review-rating-range': { 'confirmed-player': 'confirmed-player' },
  'scenario-review-session-deleted': {
    'confirmed-player': 'confirmed-player',
  },
  'scenario-video-order': { anonymous: 'anonymous' },
  'scenario-video-access': {
    anonymous: 'anonymous',
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
    'confirmed-player': 'confirmed-player',
    outsider: 'outsider',
  },
  'scenario-video-unique': { 'confirmed-player': 'confirmed-player' },
  'scenario-video-session-deleted': { 'confirmed-player': 'confirmed-player' },
  'scenario-review-video-scenario-deleted': {
    'confirmed-player': 'confirmed-player',
  },
  'scenario-create-saves': { 'creator-only': 'creator-only' },
  'scenario-create-atomic': { 'creator-only': 'creator-only' },
  'scenario-create-limit': { 'creator-only': 'creator-only' },
  'scenario-create-limit-moderator': { 'creator-only': 'creator-only' },
  'scenario-create-guest': { anonymous: 'anonymous' },
  'scenario-image-upload': { 'creator-only': 'creator-only' },
  'scenario-create-duplicate': { 'creator-only': 'creator-only' },
  'scenario-create-direct-write': { outsider: 'outsider' },
  'scenario-create-creator-deleted': { 'creator-only': 'creator-only' },
  'user-detail-readable-sessions': {
    anonymous: 'anonymous',
    outsider: 'outsider',
    'keeper-only': 'keeper-only',
    'confirmed-player': 'confirmed-player',
  },
  'user-detail-history-scope': { anonymous: 'anonymous' },
  'user-detail-history-limit': { anonymous: 'anonymous' },
  'user-detail-recruitments': { 'confirmed-player': 'confirmed-player' },
  'user-detail-reviews': { anonymous: 'anonymous' },
  'session-scenario-filter-outage': { 'creator-only': 'creator-only' },
  'session-scenario-search-guest': { anonymous: 'anonymous' },
  'session-member-search': { 'creator-only': 'creator-only' },
  'session-member-search-guest': { anonymous: 'anonymous' },
  'session-list-guest': { anonymous: 'anonymous' },
  'session-list-scope': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
    'confirmed-player': 'confirmed-player',
    outsider: 'outsider',
  },
  'session-list-groups': { 'confirmed-player': 'confirmed-player' },
  'session-list-order': { 'confirmed-player': 'confirmed-player' },
  'session-list-participant-count': { 'confirmed-player': 'confirmed-player' },
  'session-list-next': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
    'confirmed-player': 'confirmed-player',
  },
  'session-list-availability-own': { 'creator-only': 'creator-only' },
  'session-access-read': {
    anonymous: 'anonymous',
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
    'confirmed-player': 'confirmed-player',
    outsider: 'outsider',
  },
  'session-access-children': {
    anonymous: 'anonymous',
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
    'confirmed-player': 'confirmed-player',
    outsider: 'outsider',
  },
  'session-access-apply-denied': { outsider: 'outsider' },
  'session-access-withdraw': { 'confirmed-player': 'confirmed-player' },
  'session-access-not-found': { anonymous: 'anonymous', outsider: 'outsider' },
  'session-access-search': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
    'confirmed-player': 'confirmed-player',
  },
  'session-detail-manage-denied': {
    anonymous: 'anonymous',
    outsider: 'outsider',
    'confirmed-player': 'confirmed-player',
  },
  'session-detail-sheet-own': { 'confirmed-player': 'confirmed-player' },
  'session-detail-sheet-denied': {
    pending: 'outsider',
    withdrawn: 'outsider',
    outsider: 'outsider',
    'creator-only': 'creator-only',
  },
  'session-detail-sheet-apply': { outsider: 'outsider' },
  'session-detail-save': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
  },
  'session-detail-complete': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
  },
  'session-detail-seats': { 'creator-only': 'creator-only' },
  'session-detail-scenario-phase': { 'creator-only': 'creator-only' },
  'session-phase-transitions': { 'creator-only': 'creator-only' },
  'session-phase-auto-start': { 'creator-only': 'creator-only' },
  'session-detail-stale': { 'keeper-only': 'keeper-only' },
  'session-cancel-ended': { 'creator-only': 'creator-only' },
  'session-detail-invalid-input': { 'creator-only': 'creator-only' },
  'session-detail-sheet-invalid': { 'confirmed-player': 'confirmed-player' },
  'session-participation-others-denied': { outsider: 'outsider' },
  'session-apply-not-recruiting': { outsider: 'outsider' },
  'session-apply-once': { 'confirmed-player': 'confirmed-player' },
  'session-close-keeps-pending': { 'creator-only': 'creator-only' },
  'session-reopen-keeps': { 'creator-only': 'creator-only' },
  'session-withdraw-phase': { 'confirmed-player': 'confirmed-player' },
  'session-approve-role-changed': { 'creator-only': 'creator-only' },
  'session-private-fields': {
    anonymous: 'anonymous',
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
    'confirmed-player': 'confirmed-player',
    outsider: 'outsider',
  },
  'session-keeper-approval': { 'creator-only': 'creator-only' },
  'session-keeper-replaced': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
  },
  'session-keeper-replaced-creator': { 'creator-only': 'creator-only' },
  'session-review-phase': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
  },
  'session-review-ended': { 'creator-only': 'creator-only' },
  'session-reject-denied': {
    anonymous: 'anonymous',
    outsider: 'outsider',
    applicant: 'confirmed-player',
  },
  'session-reject-invalid': { 'creator-only': 'creator-only' },
  'session-bulk-reject': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
  },
  'session-bulk-reject-phase-denied': { 'creator-only': 'creator-only' },
  'session-bulk-reject-reason': { 'creator-only': 'creator-only' },
  'session-bulk-reject-denied': {
    anonymous: 'anonymous',
    outsider: 'outsider',
    applicant: 'confirmed-player',
  },
  'session-remove-participant': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
  },
  'session-remove-keeper': { 'creator-only': 'creator-only' },
  'session-remove-ended': { 'creator-only': 'creator-only' },
  'session-remove-reapply': { 'creator-only': 'creator-only' },
  'session-remove-message': { 'creator-only': 'creator-only' },
  'session-remove-denied': {
    anonymous: 'anonymous',
    outsider: 'outsider',
    'confirmed-player': 'confirmed-player',
  },
  'session-remove-creator-denied': { 'keeper-only': 'keeper-only' },
  'session-participants-direct-write-denied': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
  },
  'session-add-participant': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
  },
  'session-add-withdrawn': { 'creator-only': 'creator-only' },
  'session-add-existing': { 'creator-only': 'creator-only' },
  'session-add-seats': { 'creator-only': 'creator-only' },
  'session-add-keeper': { 'creator-only': 'creator-only' },
  'session-add-keeper-taken': { 'creator-only': 'creator-only' },
  'session-add-ended': { 'creator-only': 'creator-only' },
  'session-add-denied': {
    anonymous: 'anonymous',
    outsider: 'outsider',
    'confirmed-player': 'confirmed-player',
  },
  'session-self-confirm-denied': { outsider: 'outsider' },
  'session-review-seats': { 'creator-only': 'creator-only' },
  'session-review-unlimited': { 'creator-only': 'creator-only' },
  'session-schedule-submit': {
    'creator-only': 'creator-only',
    'confirmed-player': 'confirmed-player',
  },
  'session-schedule-submit-guest': { anonymous: 'anonymous' },
  'session-schedule-submit-non-member': { outsider: 'outsider' },
  'session-schedule-submit-others-denied': {
    'creator-only': 'creator-only',
    'confirmed-player': 'confirmed-player',
  },
  'session-schedule-submit-phase': { 'confirmed-player': 'confirmed-player' },
  'session-schedule-read-guest': { anonymous: 'anonymous' },
  'session-schedule-read-non-member': { outsider: 'outsider' },
  'session-schedule-withdrawn-kept': { 'confirmed-player': 'confirmed-player' },
  'session-schedule-deleted-with-owner': {
    'confirmed-player': 'confirmed-player',
  },
  'session-schedule-confirm-guest': { anonymous: 'anonymous' },
  'session-schedule-confirm-non-manager': {
    outsider: 'outsider',
    'confirmed-player': 'confirmed-player',
  },
  'session-schedule-confirm-phase': {
    'creator-only': 'creator-only',
    'keeper-only': 'keeper-only',
  },
  'session-schedule-confirm-date': { 'creator-only': 'creator-only' },
  'session-schedule-grid-atomic': { 'creator-only': 'creator-only' },
  'session-schedule-submit-conflict': {
    'confirmed-player': 'confirmed-player',
  },
  'session-schedule-confirm-conflict': { 'creator-only': 'creator-only' },
};

/** case・variant に対応する、役割と actor の組を返す。台帳の execution の actorBindings と比べる。 */
export const scenarioSearchBindings = (claim: {
  caseId: string;
  variant: string;
}) => {
  const actor = Object.entries(SCENARIO_SEARCH_CASES).find(
    ([caseId]) => caseId === claim.caseId,
  )?.[1]?.[claim.variant];
  return isNil(actor) ? undefined : [{ role: 'operator', actor }];
};
