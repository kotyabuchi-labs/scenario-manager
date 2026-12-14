import Image from 'next/image';
import Link from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { systemColorStyle } from '@/lib/systemColor';
import { underlineLabel } from '@/styles/interaction';

import type { EndedSessionView } from '../interface';

type PlayedScenarioCardProps = { scenario: EndedSessionView['scenario'] };

/** 遊んだシナリオへのリンクにレビューの集計を添える。 */
export const PlayedScenarioCard = ({ scenario }: PlayedScenarioCardProps) => {
  if (isNil(scenario)) return null;

  const { scenarioId, name, scenarioImageUrl, system, reviewCount, avgRating } =
    scenario;
  const reviewSummary =
    reviewCount === 0
      ? 'レビューはまだありません'
      : `レビュー ${reviewCount}件・平均 ${avgRating?.toFixed(1) ?? '—'}`;

  return (
    <Link
      href={`/scenarios/${scenarioId}`}
      className={styles.playedScenario_card}
    >
      <div
        className={styles.playedScenario_cover}
        aria-hidden="true"
        // biome-ignore lint/plugin: DB 由来のシステム色を CSS 変数で注入する
        style={systemColorStyle(system?.color)}
      >
        {scenarioImageUrl ? (
          <Image
            src={scenarioImageUrl}
            alt=""
            fill
            sizes="(max-width: 1440px) 100vw, 280px"
            className={styles.playedScenario_image}
          />
        ) : null}
      </div>
      <div className={styles.playedScenario_copy}>
        <span className={styles.playedScenario_caption}>遊んだシナリオ</span>
        <strong className={underlineLabel}>{name}</strong>
        <span className={styles.playedScenario_reviews}>{reviewSummary}</span>
      </div>
    </Link>
  );
};
