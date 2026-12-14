'use client';

import { useEffect, useEffectEvent, useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Minus, Plus } from '@phosphor-icons/react/ssr';
import { addMinutes, format } from 'date-fns';

import { sectionStack } from '../styles';
import { formatMinutesLabel } from '../timeBlockPresentation';
import { type TimeBlockEditorValues, timeBlockEditorSchema } from './schema';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Button } from '@/components/elements/button/button';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { Input } from '@/components/elements/input/input';
import {
  calcTimeBlockMinutes,
  THIRTY_MINUTES_MINUTES,
} from '@/lib/availability/timeBlockUtils';

import type { ReactNode } from 'react';
import type { AvailabilityTimeBlockInput } from '../../interface';

type AvailabilityTimeBlockEditorProps = {
  selectedDate: Date | null;
  onAddTimeBlock: (
    timeBlock: AvailabilityTimeBlockInput,
  ) => { ok: true } | { ok: false; message: string };
  isPending?: boolean;
  header: ReactNode;
  labelledBy: string;
  actionLabel: string;
  actionPlacement: 'inline' | 'below';
  showTimeControls?: boolean;
};

const fields = [
  ['startAt', '開始'],
  ['endAt', '終了'],
] as const;

const toLocalDateTimeValue = (date: Date): string =>
  format(date, "yyyy-MM-dd'T'HH:mm");

const startFromSelectedDate = (selectedDate: Date | null): Date => {
  const base = selectedDate ? new Date(selectedDate) : new Date();
  base.setMinutes(base.getMinutes() < 30 ? 0 : 30, 0, 0);
  if (base.getHours() < 9) {
    base.setHours(9, 0, 0, 0);
  }
  return base;
};

/** 分を最寄りの30分境界に四捨五入する */
const roundToNearest30 = (value: string): string => {
  if (!value) {
    return value;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  const minutes = date.getMinutes();
  const rounded = minutes < 15 ? 0 : minutes < 45 ? 30 : 60;
  date.setMinutes(rounded, 0, 0);
  return toLocalDateTimeValue(date);
};

export const AvailabilityTimeBlockEditor = ({
  selectedDate,
  onAddTimeBlock,
  isPending = false,
  header,
  labelledBy,
  actionLabel,
  actionPlacement,
  showTimeControls = false,
}: AvailabilityTimeBlockEditorProps) => {
  const id = useId();
  const inlineAction = actionPlacement === 'inline';
  const selectedDay = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : null;

  const {
    control,
    register,
    reset,
    getValues,
    setValue,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<TimeBlockEditorValues>({
    resolver: zodResolver(timeBlockEditorSchema),
    defaultValues: { startAt: '', endAt: '' },
  });
  const [startAt, endAt] = useWatch({ control, name: ['startAt', 'endAt'] });
  const duration = calcTimeBlockMinutes({ startAt, endAt });

  const resetForDay = useEffectEvent((day: string | null) => {
    const start = startFromSelectedDate(day ? selectedDate : null);
    const end = new Date(start);
    end.setHours(start.getHours() + 3);
    reset({
      startAt: toLocalDateTimeValue(start),
      endAt: toLocalDateTimeValue(end),
    });
  });

  useEffect(() => {
    resetForDay(selectedDay);
  }, [selectedDay]);

  const handleShift = (
    field: keyof TimeBlockEditorValues,
    direction: -1 | 1,
  ) => {
    const date = new Date(getValues(field));
    if (!Number.isFinite(date.getTime())) return;

    setValue(
      field,
      toLocalDateTimeValue(
        addMinutes(date, direction * THIRTY_MINUTES_MINUTES),
      ),
    );
    clearErrors();
  };

  const handleAdd = ({ startAt, endAt }: TimeBlockEditorValues) => {
    const result = onAddTimeBlock({
      startAt: new Date(startAt).toISOString(),
      endAt: new Date(endAt).toISOString(),
    });
    if (!result.ok) {
      setError('root', { message: result.message });
    }
  };

  const errorMessage =
    errors.startAt?.message ?? errors.endAt?.message ?? errors.root?.message;

  const addButton = (
    <Button type="submit" status="primary" size="md" disabled={isPending}>
      {actionLabel}
    </Button>
  );

  return (
    <BrowsePanel aria-labelledby={labelledBy} aria-busy={isPending}>
      <div className={sectionStack}>
        {header}

        <form
          className={inlineAction ? styles.inlineForm : styles.form}
          onSubmit={handleSubmit(handleAdd)}
          noValidate
        >
          <div className={inlineAction ? styles.inlineFields : styles.fields}>
            {fields.map(([field, label]) => {
              const isShiftDisabled =
                isPending || !(field === 'startAt' ? startAt : endAt);
              const inputId = `${id}-${field}`;
              return (
                <div key={field} className={styles.fieldLabel}>
                  <label htmlFor={inputId}>{label}</label>
                  <div
                    className={showTimeControls ? styles.inputRow : undefined}
                  >
                    {showTimeControls ? (
                      <IconButton
                        type="button"
                        variant="subtle"
                        status="secondary"
                        size="xs"
                        disabled={isShiftDisabled}
                        aria-label={`${label}を30分早める`}
                        onClick={() => handleShift(field, -1)}
                      >
                        <Minus aria-hidden="true" />
                      </IconButton>
                    ) : null}
                    <Input
                      {...register(field, {
                        onBlur: () =>
                          setValue(field, roundToNearest30(getValues(field))),
                      })}
                      id={inputId}
                      type="datetime-local"
                      focusStyle="field"
                      hasError={Boolean(errors[field])}
                      minW="0"
                      step={THIRTY_MINUTES_MINUTES * 60}
                      disabled={isPending}
                      aria-invalid={Boolean(errors[field])}
                      aria-describedby={
                        errors[field] ? `${id}-error` : undefined
                      }
                    />
                    {showTimeControls ? (
                      <IconButton
                        type="button"
                        variant="subtle"
                        status="secondary"
                        size="xs"
                        disabled={isShiftDisabled}
                        aria-label={`${label}を30分遅らせる`}
                        onClick={() => handleShift(field, 1)}
                      >
                        <Plus aria-hidden="true" />
                      </IconButton>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {inlineAction ? addButton : null}
          </div>

          {showTimeControls && duration > 0 ? (
            <output className={styles.duration}>
              長さ {formatMinutesLabel(duration)}
            </output>
          ) : null}
          {errorMessage ? (
            <p id={`${id}-error`} role="alert" className={styles.inlineError}>
              {errorMessage}
            </p>
          ) : null}
          {inlineAction ? null : addButton}
        </form>
      </div>
    </BrowsePanel>
  );
};
