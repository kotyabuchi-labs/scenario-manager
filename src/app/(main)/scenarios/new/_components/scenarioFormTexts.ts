import {
  SCENARIO_CREATE_FAILED_MESSAGE,
  SCENARIO_UPDATE_FAILED_MESSAGE,
} from '../../saveFailedMessages';

/** フォームの文言。登録と編集で違うものだけを並べる。 */
export type ScenarioFormTexts = {
  title: string;
  guideLabel: string;
  backLabel: string;
  submit: string;
  submitting: string;
  /** 必須の項目が欠けたまま押したときに、欠けている項目の前に読み上げる文 */
  blocked: string;
  /** 利用規約への同意の文の書き出し */
  termsLead: string;
  success: string;
  loginExpired: string;
  /** 応答を受け取れず、保存できたか分からないとき */
  unknownOutcome: string;
};

export const CREATE_FORM_TEXTS: ScenarioFormTexts = {
  title: 'シナリオを登録',
  guideLabel: 'シナリオ登録の案内',
  backLabel: '一覧に戻る',
  submit: '登録する',
  submitting: '登録中...',
  blocked: '登録できません。',
  termsLead: '登録すると、',
  success: 'シナリオを登録しました',
  loginExpired: SCENARIO_CREATE_FAILED_MESSAGE,
  unknownOutcome:
    '結果を確認できませんでした。シナリオの一覧を開いて、登録されているか確かめてください',
};

export const EDIT_FORM_TEXTS: ScenarioFormTexts = {
  title: 'シナリオを編集',
  guideLabel: 'シナリオ編集の案内',
  backLabel: 'シナリオ詳細に戻る',
  submit: '保存する',
  submitting: '保存中...',
  blocked: '保存できません。',
  termsLead: '保存すると、',
  success: 'シナリオを更新しました',
  loginExpired: SCENARIO_UPDATE_FAILED_MESSAGE,
  unknownOutcome:
    '結果を確認できませんでした。シナリオの詳細を開いて、直した内容になっているか確かめてください',
};
