'use client';

import { useId } from 'react';
import { Check, Copy } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { FormField } from '@/components/elements/form-field';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { Input } from '@/components/elements/input';

import type { CopyResult } from '@/hooks/useCopyToClipboard';

type CopyFieldProps = {
  label: string;
  value: string;
  /** この欄の値をコピーした結果。まだコピーしていないか、ほかの欄をコピーしたあとは null */
  copyResult: CopyResult | null;
  onCopy: (value: string) => void;
};

/** 書き換えられない値と、それをコピーするボタン。 */
export const CopyField = ({
  label,
  value,
  copyResult,
  onCopy,
}: CopyFieldProps) => {
  const id = useId();
  const isCopied = copyResult === 'success';

  return (
    <FormField
      id={id}
      label={label}
      error={
        copyResult === 'error'
          ? { message: 'コピーできませんでした' }
          : undefined
      }
    >
      <Input
        id={id}
        readOnly
        value={value}
        className={styles.copyField_input}
        suffix={
          <IconButton
            type="button"
            size="xs"
            variant="ghost"
            status={isCopied ? 'success' : 'secondary'}
            className={styles.copyField_button}
            aria-label={`${label}をコピー`}
            onClick={() => onCopy(value)}
          >
            {isCopied ? (
              <Check weight="bold" aria-hidden="true" />
            ) : (
              <Copy aria-hidden="true" />
            )}
          </IconButton>
        }
      />
      <output className={styles.srOnly}>
        {isCopied ? `${label}をコピーしました` : null}
      </output>
    </FormField>
  );
};

export type { CopyFieldProps };
