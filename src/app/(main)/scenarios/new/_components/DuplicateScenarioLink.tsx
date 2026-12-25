import Link from 'next/link';

import * as styles from './styles';

import { policyNoteStyles } from '@/components/blocks/PolicyNote';

import type { ScenarioDuplicate } from '../../scenarioSaveCheck';

type DuplicateScenarioLinkProps = Pick<ScenarioDuplicate, 'scenarioId'>;

/** 重なったシナリオの詳細を開く。入力中の内容を残すため、新しいタブで開く。 */
export const DuplicateScenarioLink = ({
  scenarioId,
}: DuplicateScenarioLinkProps) => (
  <p className={styles.duplicateNote}>
    <Link
      href={`/scenarios/${scenarioId}`}
      target="_blank"
      rel="noopener"
      className={policyNoteStyles.note_link}
    >
      登録済みのシナリオを見る
      <span className={policyNoteStyles.note_newTab}>（新しいタブで開く）</span>
    </Link>
  </p>
);
