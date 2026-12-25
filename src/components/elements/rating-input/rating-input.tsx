'use client';

import { RatingGroup } from '@ark-ui/react/rating-group';
import { Star } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { underlineLabel } from '@/styles/interaction';

import type { ReactNode } from 'react';

type RatingInputProps = {
  label: ReactNode;
  /** 付けていないときは null */
  value: number | null;
  onChange: (value: number | null) => void;
};

const RATINGS = [1, 2, 3, 4, 5];
const translations = { ratingValueText: (index: number) => `星${index}つ` };

/** 星1〜5で評価を付ける。付けた評価は外せる。 */
export const RatingInput = ({ label, value, onChange }: RatingInputProps) => (
  <RatingGroup.Root
    count={RATINGS.length}
    value={value ?? 0}
    // 星1から矢印キーで下げると 0 が届く
    onValueChange={(details) =>
      onChange(details.value === 0 ? null : details.value)
    }
    translations={translations}
    className={styles.ratingInput}
  >
    <RatingGroup.Label className={styles.ratingInput_label}>
      {label}
    </RatingGroup.Label>
    <div className={styles.ratingInput_row}>
      <RatingGroup.Control className={styles.ratingInput_stars}>
        {RATINGS.map((rating) => (
          <RatingGroup.Item
            key={rating}
            index={rating}
            aria-roledescription="評価"
            className={styles.ratingInput_star}
          >
            <Star size={28} aria-hidden />
            <Star size={28} weight="fill" aria-hidden />
          </RatingGroup.Item>
        ))}
      </RatingGroup.Control>
      <Button
        type="button"
        variant="ghost"
        status="secondary"
        size="xs"
        className="group"
        aria-disabled={isNil(value)}
        onClick={() => onChange(null)}
      >
        <span className={underlineLabel}>評価を外す</span>
      </Button>
    </div>
  </RatingGroup.Root>
);

export type { RatingInputProps };
