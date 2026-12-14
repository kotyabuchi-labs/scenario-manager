'use client';

import { useId } from 'react';

import * as styles from './styles';

import { Chip } from '@/components/elements/Chip';
import { FormField } from '@/components/elements/form-field';

import type { ComponentProps } from 'react';
import type { Tag } from '../../interface';

type TagToggleFieldProps = {
  tags: readonly Pick<Tag, 'tagId' | 'name'>[];
  value: readonly Tag['tagId'][];
  onChange: (value: Tag['tagId'][]) => void;
  error?: ComponentProps<typeof FormField>['error'];
};

/** 渡された順でタグを表示し、選択状態をチップで切り替える。 */
export const TagToggleField = ({
  tags,
  value,
  onChange,
  error,
}: TagToggleFieldProps) => {
  const errorId = useId();

  return (
    <FormField
      label="タグ"
      error={error}
      errorId={errorId}
      aria-describedby={error?.message ? errorId : undefined}
    >
      <div className={styles.tagOptions}>
        {tags.map(({ tagId, name }) => {
          const isSelected = value.includes(tagId);

          return (
            <Chip
              key={tagId}
              label={name}
              selected={isSelected}
              onClick={() =>
                onChange(
                  isSelected
                    ? value.filter((id) => id !== tagId)
                    : [...value, tagId],
                )
              }
            />
          );
        })}
      </div>
    </FormField>
  );
};
