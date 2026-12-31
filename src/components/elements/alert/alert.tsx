'use client';

import { ark } from '@ark-ui/react/factory';
import {
  Check,
  Info,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react/ssr';
import { match } from 'ts-pattern';

import { alert } from '@/styled-system/recipes';

import type { ComponentProps } from 'react';

export type AlertVariant = 'soft' | 'subtle' | 'outline';
export type AlertStatus = 'info' | 'success' | 'warning' | 'danger';

/** 印の名前。色と形だけで種類を伝えない。 */
const STATUS_LABELS = {
  info: 'お知らせ',
  success: '成功',
  warning: '注意',
  danger: 'エラー',
} as const satisfies Record<AlertStatus, string>;

type Props = {
  title?: string;
  description?: string;
  variant?: AlertVariant;
  status?: AlertStatus;
  subIcon?: React.ReactNode;
  onActionClick?: () => void;
  /** 文の下に置く、次の行動のボタン */
  nextStep?: React.ReactNode;
} & ComponentProps<typeof ark.div>;

/** 知らせの面。読み上げの領域は持たないので、あとから出すときは使う側が aria-live の中に置く。 */
export const Alert = ({
  variant = 'soft',
  status = 'info',
  title,
  description,
  subIcon,
  onClick,
  onActionClick,
  nextStep,
  ...props
}: Props) => {
  const recipe = alert({
    variant,
    status,
    hasAction: !!onClick,
    hasNextStep: Boolean(nextStep),
  });

  return (
    <ark.div
      onClick={(e) => {
        onClick?.(e);
      }}
      className={recipe.root}
      {...props}
    >
      <ark.svg
        role="img"
        aria-label={STATUS_LABELS[status]}
        className={recipe.icon}
        asChild
      >
        {match(status)
          .with('info', () => <Info size="20" />)
          .with('success', () => <Check size="20" />)
          .with('warning', () => <Warning size="20" />)
          .with('danger', () => <WarningCircle size="20" />)
          .exhaustive()}
      </ark.svg>
      <ark.div className={recipe.content}>
        {title && <ark.h5 className={recipe.title}>{title}</ark.h5>}
        {description && (
          <ark.div className={recipe.description}>{description}</ark.div>
        )}
        {nextStep}
      </ark.div>
      {onActionClick && (
        <ark.button
          className={recipe.actionButton}
          aria-label="閉じる"
          onClick={(e) => {
            e.stopPropagation();
            onActionClick?.();
          }}
        >
          <ark.svg aria-hidden="true" className={recipe.icon} asChild>
            {subIcon || <X size="20" />}
          </ark.svg>
        </ark.button>
      )}
    </ark.div>
  );
};
