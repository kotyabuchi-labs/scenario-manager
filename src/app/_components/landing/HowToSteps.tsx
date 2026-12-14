import { STEPS } from './content';
import * as styles from './styles';

export const HowToSteps = () => (
  <section aria-labelledby="how-to-title" className={styles.steps_section}>
    <h2 id="how-to-title" className={styles.section_title}>
      かんたんな使い方
    </h2>
    {/* biome-ignore lint/a11y/noRedundantRoles lint/a11y/useSemanticElements: マーカーを消してもSafariでリストとして読み上げる。 */}
    <ol role="list" className={styles.steps_list}>
      {STEPS.map((step) => (
        <li key={step.number} className={styles.steps_panel}>
          <span aria-hidden="true" className={styles.steps_number}>
            {step.number}
          </span>
          <h3 className={styles.steps_title}>{step.title}</h3>
          <p className={styles.steps_description}>{step.description}</p>
        </li>
      ))}
    </ol>
  </section>
);
