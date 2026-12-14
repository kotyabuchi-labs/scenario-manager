import { SYSTEMS } from './content';
import * as styles from './styles';

export const SupportedSystems = () => (
  <section aria-labelledby="systems-title" className={styles.systems_section}>
    <div className={styles.section_heading}>
      <h2 id="systems-title" className={styles.systems_title}>
        対応システム
      </h2>
      <p className={styles.section_description}>
        ここにないシステムも、シナリオ登録のときに追加できます
      </p>
    </div>
    {/* biome-ignore lint/a11y/noRedundantRoles lint/a11y/useSemanticElements: マーカーを消してもSafariでリストとして読み上げる。 */}
    <ul role="list" className={styles.systems_list}>
      {SYSTEMS.map((system) => (
        <li key={system.name} className={styles.systems_item}>
          <span
            aria-hidden="true"
            className={styles.systems_swatch[system.tint]}
          />
          {system.name}
        </li>
      ))}
    </ul>
  </section>
);
