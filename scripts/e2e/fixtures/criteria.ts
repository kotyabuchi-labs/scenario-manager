import { REQUIREMENTS_DIR } from '../criteria';

import type { RequirementEntry } from '../criteria';
import type { CriteriaState } from '../criteriaCoverage';

export const CRITERIA_ID_FIXTURE = 'sample.feature.add';
export const REQUIREMENTS_FILE_FIXTURE = `${REQUIREMENTS_DIR}/requirements-sample.md`;

type Criterion = Exclude<RequirementEntry, { kind: 'decision' }>;

/** 状態・種類を指定できる受け入れ条件のテストデータ。 */
export const criterionFixture = (
  overrides: Partial<Criterion> = {},
): Criterion => ({
  id: CRITERIA_ID_FIXTURE,
  kind: 'behavior',
  status: 'active',
  statement: '追加した項目が一覧に表示される',
  file: REQUIREMENTS_FILE_FIXTURE,
  line: 11,
  ...overrides,
});

/** Git上の要件定義書と作業ツリーの両方で使うテストデータ。 */
export const behaviorRequirementsFixture = (
  criteria: readonly Criterion[] = [criterionFixture()],
) => {
  const block = [
    '```criteria',
    ...criteria.flatMap(({ id, kind, status, statement }) => [
      `- id: ${id}`,
      `  kind: ${kind}`,
      `  status: ${status}`,
      `  statement: ${statement}`,
    ]),
    '```',
  ];
  return [
    '# サンプル 要件定義書',
    '- 状態: 確定',
    '- 画面モック: なし',
    '- 関連する計画: なし',
    '## 1. 目的',
    '## 2. 利用者と権限',
    '## 3. 範囲',
    '## 4. 利用者の流れ',
    '## 5. 機能要件',
    ...block,
    '## 6. 業務ルールと不変条件',
    '## 7. 入力の検証とエラー時の振る舞い',
    '## 8. 非機能要件',
    '## 9. 決定事項',
    '## 10. 未決定事項',
    '',
  ].join('\n');
};

/** 要件定義書が無い一時リポジトリの静的収集結果。 */
export const emptyCriteriaState = (): CriteriaState => ({
  requirements: { entries: [], files: [], problems: [] },
  caseLinks: [],
  testLinks: { links: [], problems: [] },
});

/** 要件定義書が無い一時リポジトリの静的証跡。 */
export const emptyCriteriaCoverage = () => ({
  criteria: [],
  pending: { schemaVersion: 1 as const, ids: [] },
  downgraded: [],
});
