/** シナリオを登録できなかったときの文言。正本は requirements-scenarios-new.md の scenarios.new.error.save-failed */
export const SCENARIO_CREATE_FAILED_MESSAGE = 'シナリオの作成に失敗しました';

/** シナリオの編集を保存できなかったときの文言。正本は requirements-scenarios-edit.md の scenarios.edit.error.save-failed */
export const SCENARIO_UPDATE_FAILED_MESSAGE = 'シナリオの更新に失敗しました';

/** 編集の画面に要るものを取得できなかったときの文言 */
export const SCENARIO_EDIT_LOAD_FAILED_MESSAGE =
  'シナリオの編集に必要な情報の取得に失敗しました';

/** ほかのシナリオと重なった欄に出す理由 */
export const DUPLICATE_MESSAGES = {
  name: '同じシステムに同名のシナリオが既に登録されています',
  distributeUrl: 'この配布URLのシナリオは既に登録されています',
} as const;

/** 登録の回数の上限に達したときの文言。荒らしの手がかりになるので、数値は出さない。 */
export const SCENARIO_LIMIT_MESSAGE =
  'しばらく時間をおいてから再度お試しください';
