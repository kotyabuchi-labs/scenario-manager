'use client';

import { useId, useState } from 'react';
import {
  Calendar,
  MagnifyingGlass,
  ShieldCheck,
  Star,
} from '@phosphor-icons/react/ssr';

import { FEATURES } from './content';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';

type Feature = (typeof FEATURES)[number];

const FEATURE_ICONS = {
  search: MagnifyingGlass,
  session: Calendar,
  memory: Star,
  spoiler: ShieldCheck,
};

export const FeatureShowcase = () => {
  const [feature, setFeature] = useState<Feature>(FEATURES[0]);
  const previewId = useId();

  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className={styles.features_section}
    >
      <div className={styles.section_heading}>
        <h2 id="features-title" className={styles.section_title}>
          主な機能
        </h2>
        <p className={styles.section_description}>
          シナリオ選びから当日のあとまで
        </p>
      </div>
      <div className={styles.features_panel}>
        <fieldset aria-label="機能を選ぶ" className={styles.features_group}>
          {FEATURES.map((option) => {
            const Icon = FEATURE_ICONS[option.id];
            const titleId = `${previewId}-${option.id}-title`;
            const descriptionId = `${previewId}-${option.id}-description`;

            return (
              <Button
                key={option.id}
                type="button"
                status="secondary"
                className={styles.features_button}
                aria-pressed={feature.id === option.id}
                aria-controls={previewId}
                aria-labelledby={titleId}
                aria-describedby={descriptionId}
                onClick={() => setFeature(option)}
              >
                <span className={styles.features_icon} aria-hidden="true">
                  <Icon />
                </span>
                <span className={styles.features_buttonCopy}>
                  <strong id={titleId} className={styles.features_buttonTitle}>
                    {option.title}
                  </strong>
                  <span
                    id={descriptionId}
                    className={styles.features_description}
                  >
                    {option.description}
                  </span>
                </span>
              </Button>
            );
          })}
        </fieldset>
        <div id={previewId} className={styles.features_preview}>
          <p className={styles.features_label}>{feature.label}</p>
          <h3 aria-live="polite" className={styles.features_previewTitle}>
            {feature.heading}
          </h3>
          {/* biome-ignore lint/a11y/noRedundantRoles lint/a11y/useSemanticElements: マーカーを消してもSafariでリストとして読み上げる。 */}
          <ul role="list" className={styles.features_items}>
            {feature.items.map((item) => (
              <li key={item.title} className={styles.features_item}>
                <span className={styles.features_badge[item.tint]}>
                  {item.badge}
                </span>
                <div className={styles.features_itemCopy}>
                  <strong>{item.title}</strong>
                  <span className={styles.features_meta}>{item.meta}</span>
                </div>
              </li>
            ))}
          </ul>
          <p className={styles.features_description}>{feature.note}</p>
        </div>
      </div>
    </section>
  );
};
