'use client';

import { ImageSquare, X } from '@phosphor-icons/react/ssr';
import Image from 'next/image';
import { isNil } from 'ramda';

import { formatHandoutType } from './formatters';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { formatPlayerCount, formatPlaytime } from '@/lib/formatters';

import type { ScenarioSummary } from '../../interface';

type ScenarioSelectedCardProps = {
  scenario: ScenarioSummary;
  onClear: () => void;
  onChange: () => void;
};

export const ScenarioSelectedCard = ({
  scenario,
  onClear,
  onChange,
}: ScenarioSelectedCardProps) => {
  const imageUrl = scenario.scenarioImageUrl;
  const metadata = [
    formatPlayerCount(scenario.minPlayer, scenario.maxPlayer),
    formatPlaytime(scenario.minPlaytime, scenario.maxPlaytime),
    formatHandoutType(scenario.handoutType),
  ];

  return (
    <div className={styles.scenarioCard}>
      <div className={styles.scenarioCard_thumbnail} aria-hidden="true">
        {!isNil(imageUrl) && imageUrl !== '' ? (
          <Image
            src={imageUrl}
            alt=""
            fill
            unoptimized
            className={styles.scenarioCard_image}
          />
        ) : (
          <ImageSquare />
        )}
      </div>
      <div className={styles.scenarioCard_content}>
        <p className={styles.scenarioCard_system}>{scenario.systemName}</p>
        <h3 className={styles.scenarioCard_title}>{scenario.name}</h3>
        <p className={styles.scenarioCard_meta}>{metadata.join(' ・ ')}</p>
      </div>
      <div className={styles.scenarioCard_actions}>
        <Button
          type="button"
          variant="ghost"
          status="secondary"
          size="xs"
          onClick={onChange}
          aria-label="シナリオを変更"
        >
          変更
        </Button>
        <IconButton
          type="button"
          aria-label="シナリオの選択を外す"
          onClick={onClear}
          variant="ghost"
          status="secondary"
          size="xs"
        >
          <X aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  );
};

export type { ScenarioSelectedCardProps };
