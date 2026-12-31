import { Listbox } from '@ark-ui/react/listbox';
import Image from 'next/image';
import { isNil } from 'ramda';

import * as styles from './styles';

import { systemColorStyle } from '@/lib/systemColor';

import type { ScenarioListItem } from '@/app/(main)/scenarios/interface';

type ScenarioQuickSearchOptionProps = {
  scenario: Pick<
    ScenarioListItem,
    'scenarioId' | 'name' | 'scenarioImageUrl'
  > & { system: Pick<ScenarioListItem['system'], 'name' | 'color'> };
  isHighlighted: boolean;
};

/** 結果の1行。ネタバレになりうる概要やタグは出さない。 */
export const ScenarioQuickSearchOption = ({
  scenario,
  isHighlighted,
}: ScenarioQuickSearchOptionProps) => (
  <Listbox.Item
    item={scenario.scenarioId}
    aria-selected={isHighlighted}
    className={styles.option}
  >
    <span
      className={styles.thumbnail}
      // biome-ignore lint/plugin: DB 由来のシステム色を CSS 変数で注入する
      style={systemColorStyle(scenario.system.color)}
      aria-hidden="true"
    >
      {isNil(scenario.scenarioImageUrl) ? null : (
        <Image
          src={scenario.scenarioImageUrl}
          alt=""
          fill
          sizes="48px"
          className={styles.thumbnailImage}
        />
      )}
    </span>
    <span className={styles.optionText}>
      <span className={styles.systemName}>{scenario.system.name}</span>{' '}
      <span className={styles.scenarioName}>{scenario.name}</span>
    </span>
    {isHighlighted ? (
      <span className={styles.enterHint} aria-hidden="true">
        <kbd className={styles.keycap}>Enter</kbd>
      </span>
    ) : null}
  </Listbox.Item>
);

export type { ScenarioQuickSearchOptionProps };
