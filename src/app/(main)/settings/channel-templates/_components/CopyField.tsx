'use client';

import { useId } from 'react';
import { Check } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard';

type CopyFieldProps = {
  label: string;
  value: string;
};

/** 書き換えられない値と、それをコピーするボタン。 */
export const CopyField = ({ label, value }: CopyFieldProps) => {
  const id = useId();
  const { copyResult, copy } = useCopyToClipboard();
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
      <div className={styles.copyField}>
        <Input id={id} readOnly value={value} />
        <Button
          type="button"
          variant="subtle"
          status={isCopied ? 'success' : 'secondary'}
          prefix={isCopied ? <Check aria-hidden="true" /> : undefined}
          aria-label={isCopied ? undefined : `${label}をコピー`}
          onClick={() => copy(value)}
        >
          {isCopied ? 'コピーしました' : 'コピー'}
        </Button>
      </div>
      <output className={styles.srOnly}>
        {isCopied ? `${label}をコピーしました` : null}
      </output>
    </FormField>
  );
};

export type { CopyFieldProps };
