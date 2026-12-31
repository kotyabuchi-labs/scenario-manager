/** シナリオを登録できなかったときの文言。正本は requirements-scenarios-new.md の scenarios.new.error.save-failed-named */
export const SCENARIO_CREATE_FAILED_MESSAGE = 'シナリオを登録できませんでした';

/** シナリオの編集を保存できなかったときの文言。正本は requirements-scenarios-edit.md の scenarios.edit.error.save-failed-named */
export const SCENARIO_UPDATE_FAILED_MESSAGE = 'シナリオを更新できませんでした';

/** 編集の画面に要るものを取得できなかったときの文言 */
export const SCENARIO_EDIT_LOAD_FAILED_MESSAGE =
  'シナリオの編集に必要な情報を取得できませんでした';

/** ほかのシナリオと重なった欄に出す理由 */
export const DUPLICATE_MESSAGES = {
  name: '同じシステムに同名のシナリオが既に登録されています',
  distributeUrl: 'この配布URLのシナリオは既に登録されています',
} as const;

/**
 * 登録の回数の上限に達したときの文言。待つ長さは DB のトリガー（limit_scenario_creation）の数える期間に合わせる。
 * 荒らしの手がかりになるので、件数は出さない。
 */
export const SCENARIO_LIMIT_MESSAGE =
  'いまはこれ以上シナリオを登録できません。1時間たつと、また登録できます。';
