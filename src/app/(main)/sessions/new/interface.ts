import type { ScenarioRow, ScenarioSystemRow } from '@/db/helpers';

/**
 * シナリオ検索結果と選択カードの表示情報
 */
type ScenarioSummary = Pick<
  ScenarioRow,
  | 'scenarioId'
  | 'name'
  | 'author'
  | 'minPlayer'
  | 'maxPlayer'
  | 'minPlaytime'
  | 'maxPlaytime'
  | 'handoutType'
  | 'scenarioImageUrl'
> & {
  systemName: ScenarioSystemRow['name'];
  systemColor: ScenarioSystemRow['color'];
};

/** システム一覧の軽量型（ScenarioSystemRow から導出） */
type SystemSummary = Pick<ScenarioSystemRow, 'systemId' | 'name'>;

export type { ScenarioSummary, SystemSummary };
