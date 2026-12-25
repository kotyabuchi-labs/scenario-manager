import { EDIT_FORM_TEXTS } from '../../../new/_components/scenarioFormTexts';
import * as styles from './styles';

import { LinkButton } from '@/components/elements/link-button';

type ScenarioEditDeniedProps = {
  scenarioId: string;
};

/** 編集できない利用者に、フォームの代わりに理由と詳細への戻り道を出す。 */
export const ScenarioEditDenied = ({ scenarioId }: ScenarioEditDeniedProps) => (
  <section
    aria-labelledby="scenario-edit-denied-title"
    className={styles.editDenied_panel}
  >
    <h1 id="scenario-edit-denied-title" className={styles.editDenied_title}>
      {EDIT_FORM_TEXTS.title}
    </h1>
    <p className={styles.editDenied_message}>
      このシナリオを編集できるのは、登録した人と運営だけです
    </p>
    <div className={styles.editDenied_actions}>
      <LinkButton
        href={`/scenarios/${scenarioId}`}
        variant="subtle"
        status="secondary"
      >
        {EDIT_FORM_TEXTS.backLabel}
      </LinkButton>
    </div>
  </section>
);
