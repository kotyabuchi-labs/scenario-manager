/** シナリオの登録と編集の画面の isolated の case で使う fixture。登録する1人だけを作る。 */
export const SCENARIO_CREATE_FIXTURE = 'scenario-create';
export const SCENARIO_CREATE_ROLES = ['creator-only'];
export const SCENARIO_CREATE_VARIANT = 'creator';

/** case ごとに、登録されているはずのシナリオと、それに付いたタグの数。両方の構成で流す。 */
type ScenarioCreateCaseDefinition = { scenarios: number; tags: number };

// 台帳と実登録を同時に減らしても、受入済みの条件を削減しない。登録画面の case を足す Step で行を足す。
export const SCENARIO_CREATE_CASES: Readonly<
  Record<string, ScenarioCreateCaseDefinition>
> = {
  // すべての欄を入れて登録し、一覧と詳細に出る（scenarios.new.submit.persisted・appears-in-list）
  'scenario-create-persists': { scenarios: 1, tags: 1 },
  // 選んだ画像が詳細に出る（scenarios.new.submit.thumbnail）
  'scenario-create-thumbnail': { scenarios: 1, tags: 0 },
  // 選んでから外した画像は付かない（scenarios.new.submit.thumbnail-removed）
  'scenario-create-thumbnail-removed': { scenarios: 1, tags: 0 },
  // 登録せずに一覧へ戻る（scenarios.new.form.cancel）
  'scenario-create-cancel': { scenarios: 0, tags: 0 },
  // 登録したシナリオを編集で直し、タグを付ける（scenarios.edit.submit.persisted・list-follows）
  'scenario-edit-persists': { scenarios: 1, tags: 1 },
};

/** 表にある case の定義を返す。Object の既定の名前（constructor など）を case と取り違えない。 */
export const scenarioCreateCase = (caseId: string) =>
  Object.hasOwn(SCENARIO_CREATE_CASES, caseId)
    ? SCENARIO_CREATE_CASES[caseId]
    : undefined;
