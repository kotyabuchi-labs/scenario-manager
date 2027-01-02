/** セッション詳細と参加で保存したあとの表示を確かめる isolated の case。参加申請の fixture を使う。 */
export const SESSION_DETAIL_VARIANT = 'detail';

/** case ごとに、操作する立場と、別の画面で見る立場。両方の構成で流す。 */
type SessionDetailCaseDefinition = {
  operator: string;
  observer?: string;
  /** 申請者の参加行ができる case か。 */
  hasApplicant?: true;
};

// 台帳と実登録を同時に減らしても、受入済みの条件を削減しない。
export const SESSION_DETAIL_CASES: Readonly<
  Record<string, SessionDetailCaseDefinition>
> = {
  // 基本情報と GMメモを保存して再読み込みする（sessions.detail.info.edit-persists・memo.persists）
  'session-detail-edits-persist': { operator: 'creator-only' },
  // リンクの追加・変更・削除を参加者が見る（sessions.detail.links.persists）
  'session-detail-links-persist': {
    operator: 'creator-only',
    observer: 'confirmed-player',
  },
  // 参加者が保存したキャラシを主催者が見る（sessions.detail.sheet.edit-persists）
  'session-detail-sheet-persist': {
    operator: 'confirmed-player',
    observer: 'creator-only',
  },
  // 募集の締め切りをほかの利用者が見る（sessions.detail.phase.close-recruiting-persists）
  'session-detail-close-recruiting-persist': {
    operator: 'creator-only',
    observer: 'applicant',
  },
  // 募集の再開をほかの利用者が見る（sessions.detail.phase.reopen-persists）
  'session-detail-reopen-persist': {
    operator: 'creator-only',
    observer: 'applicant',
  },
  // 存在しないセッションを開く（sessions.detail.view.not-found）
  'session-detail-not-found': { operator: 'applicant' },
  // 申請を承認したあとに、申請者が見る（sessions.participation.review.approve-persists）
  'session-detail-approve-persist': {
    operator: 'creator-only',
    observer: 'applicant',
    hasApplicant: true,
  },
  // 辞退したあとに、主催者が見る（sessions.participation.withdraw.persists）
  'session-detail-withdraw-persist': {
    operator: 'confirmed-player',
    observer: 'creator-only',
  },
  // 参加者を外して再読み込みする（sessions.participation.remove.persists）
  'session-detail-remove-persist': { operator: 'creator-only' },
  // 参加者を追加したあとに、追加された人が見る（sessions.participation.add.persists）
  'session-detail-add-persist': {
    operator: 'creator-only',
    observer: 'applicant',
    hasApplicant: true,
  },
  // 募集詳細で申請し、確認してから取り消す。取り消すまでの申請を主催者が見る
  'recruitment-application-round-trip': {
    operator: 'applicant',
    observer: 'creator-only',
    hasApplicant: true,
  },
  // 主催者をフォローし、フォロワーのみの募集を見つけ、主催者に外される（users.follow の toggle.persists・list・recruitments.filter）
  'session-detail-follow-persist': {
    operator: 'outsider',
    observer: 'creator-only',
  },
  // 退会の確認から、中止になるセッションを開く（settings.withdrawal.confirm.open-session）
  'settings-withdrawal-open-session': { operator: 'creator-only' },
};

/** 表にある case の定義を返す。Object の既定の名前（constructor など）を case と取り違えない。 */
export const sessionDetailCase = (caseId: string) =>
  Object.hasOwn(SESSION_DETAIL_CASES, caseId)
    ? SESSION_DETAIL_CASES[caseId]
    : undefined;
