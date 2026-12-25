'use client';

import { Clock, ImageSquare, Users } from '@phosphor-icons/react/ssr';
import Image from 'next/image';
import Link from 'next/link';
import { isNil } from 'ramda';

import { buildScenarioDetailHref } from '../routePaths';
import { ScenarioFavoriteButton } from './ScenarioFavoriteButton';
import * as styles from './styles';

import { Tag } from '@/components/elements/Tag';
import { formatPlayerCount, formatPlaytime } from '@/lib/formatters';
import { systemColorStyle } from '@/lib/systemColor';
import { underlineLabel } from '@/styles/interaction';

import type { ScenarioCardProps } from '../interface';

export const ScenarioCard = ({
  scenario,
  listHref,
  titleLevel: Title = 'h2',
}: ScenarioCardProps) => {
  const { scenarioId } = scenario;
  const isPreview = isNil(scenarioId);
  const tags = scenario.tags
    ? scenario.tags.slice(0, 3)
    : scenario.scenarioTags
      ? scenario.scenarioTags.map((st) => st.tag).slice(0, 3)
      : [];

  return (
    <article
      className={
        isPreview
          ? styles.scenarioCard({ variant: 'preview' })
          : styles.scenarioCardInteractive
      }
      // biome-ignore lint/plugin: DB 由来のシステム色を CSS 変数で注入する
      style={systemColorStyle(scenario.system.color)}
    >
      {/* サムネイル */}
      <div className={styles.cardThumbnail}>
        {!isNil(scenario.scenarioImageUrl) ? (
          <Image
            src={scenario.scenarioImageUrl}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 280px"
            unoptimized={scenario.scenarioImageUrl.startsWith('blob:')}
            className={styles.cardThumbnailImage}
          />
        ) : (
          <div className={styles.cardThumbnailPlaceholderWithTint}>
            <ImageSquare className={styles.cardThumbnailPlaceholderIcon} />
            <span className={styles.cardThumbnailPlaceholderText}>
              No Image
            </span>
          </div>
        )}

        {/* システム名ラベル（逆角丸カットアウト） */}
        <div className={styles.cardSystemLabel}>
          <span className={styles.cardSystemLabelText}>
            {scenario.system.name}
          </span>
        </div>

        {/* お気に入りボタン（状態を確認できなかったときは、未登録に見せないよう出さない） */}
        {!isPreview && !isNil(scenario.isFavorite) && (
          <ScenarioFavoriteButton
            scenarioId={scenarioId}
            name={scenario.name}
            isFavorite={scenario.isFavorite}
          />
        )}
      </div>

      {/* コンテンツ */}
      <div className={styles.cardContent}>
        {/* シナリオ名 */}
        <Title className={styles.cardTitle}>
          {isPreview ? (
            <span>{scenario.name}</span>
          ) : (
            <Link
              href={buildScenarioDetailHref(scenarioId, listHref)}
              className={styles.scenarioCardLink}
              prefetch={false}
              data-scenario-id={scenarioId}
            >
              <span className={underlineLabel}>{scenario.name}</span>
            </Link>
          )}
        </Title>

        {/* メタ情報 */}
        <div className={styles.cardMeta}>
          <div className={styles.cardMetaItem}>
            <Users className={styles.cardMetaIcon} />
            <span>
              {formatPlayerCount(scenario.minPlayer, scenario.maxPlayer)}
            </span>
          </div>
          <div className={styles.cardMetaItem}>
            <Clock className={styles.cardMetaIcon} />
            <span>
              {formatPlaytime(scenario.minPlaytime, scenario.maxPlaytime)}
            </span>
          </div>
        </div>

        {/* タグ */}
        {tags.length > 0 && (
          <div className={styles.cardTags}>
            {tags.map((tag) => (
              <Tag
                key={tag.tagId}
                label={tag.name}
                color={tag.color}
                size="sm"
              />
            ))}
          </div>
        )}

        {/* 概要 */}
        {!isNil(scenario.description) && (
          <p className={styles.cardDescription}>{scenario.description}</p>
        )}
      </div>
    </article>
  );
};
