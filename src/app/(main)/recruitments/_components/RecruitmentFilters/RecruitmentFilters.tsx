'use client';

import { useCallback, useEffect, useId, useReducer, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MagnifyingGlass } from '@phosphor-icons/react/ssr';
import { equals, isNil } from 'ramda';

import { getRecruitmentFilterChips } from './activeFilters';
import { type SearchFormValues, searchFormSchema } from './schema';
import * as styles from './styles';

import { PUBLIC_SEARCH_PHASES } from '@/app/(main)/sessions/publicSearchPhases';
import {
  BrowseFilterClearButton,
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Chip } from '@/components/elements/Chip';
import { Checkbox } from '@/components/elements/checkbox';
import { DatePicker, parseDate } from '@/components/elements/date-picker';
import { Input } from '@/components/elements/input';
import { SessionPhases } from '@/db/enum';

import type { ScenarioSystem } from '@/app/(main)/sessions/interface';

export type RecruitmentFiltersProps = {
  systems: readonly Pick<ScenarioSystem, 'systemId' | 'name'>[];
  values: SearchFormValues;
  onChange: (next: SearchFormValues) => boolean;
  onClear: () => void;
  variant?: 'panel' | 'sheet';
};

const PHASE_HINTS = {
  RECRUITING: '参加を申請できる',
  PREPARATION: '募集を締め切り、準備中',
};

const DATE_FIELDS = [
  { name: 'dateFrom', label: 'から', accessibleLabel: '開催日の開始' },
  { name: 'dateTo', label: 'まで', accessibleLabel: '開催日の終了' },
] as const;

const toDatePickerValue = (value: string | undefined) => {
  if (isNil(value) || value === '') return [];
  try {
    return [parseDate(value)];
  } catch {
    return [];
  }
};

/** 募集の条件を編集し、検証に通った操作をその場で反映する。 */
export const RecruitmentFilters = ({
  systems,
  values,
  onChange,
  onClear,
  variant = 'panel',
}: RecruitmentFiltersProps) => {
  const id = useId();
  const titleId = `${id}-title`;
  const keywordId = `${id}-keyword`;
  const dateHintId = `${id}-date-hint`;
  const dateErrorId = `${id}-date-error`;
  const receivedValues = useRef<SearchFormValues | null>(null);
  const appliedValues = useRef(values);
  const revision = useRef(0);
  const [datePickerKey, resetDatePickers] = useReducer(
    (key: number) => key + 1,
    0,
  );
  const {
    register,
    getValues,
    setValue,
    reset,
    trigger,
    watch,
    formState: { errors },
  } = useForm<SearchFormValues>({
    resolver: zodResolver(searchFormSchema),
    defaultValues: values,
  });

  const resetFilters = useCallback(
    (next: SearchFormValues) => {
      reset(next);
      // DatePicker が保持する入力欄の表示文字列も初期化する。
      resetDatePickers();
    },
    [reset],
  );

  useEffect(() => {
    if (equals(receivedValues.current, values)) return;
    receivedValues.current = values;
    // 適用された条件が親から戻るときは、未確定の入力を維持する。
    if (!equals(appliedValues.current, values)) {
      revision.current += 1;
      appliedValues.current = values;
      resetFilters(values);
    }
    if (!searchFormSchema.safeParse(values).success) void trigger();
  }, [values, resetFilters, trigger]);

  const draft = watch();
  const canClear = getRecruitmentFilterChips(draft, systems).length > 0;
  const dateError = errors.dateFrom?.message;

  const handleApply = async (includeKeyword = false) => {
    const currentRevision = ++revision.current;
    const isValid = await trigger();
    if (!isValid || currentRevision !== revision.current) return;

    const current = getValues();
    const next = {
      ...current,
      q: includeKeyword ? current.q : appliedValues.current.q,
    };
    if (onChange(next)) {
      appliedValues.current = next;
    } else {
      resetFilters({
        ...appliedValues.current,
        q: includeKeyword ? appliedValues.current.q : current.q,
      });
    }
  };

  const handleClear = () => {
    revision.current += 1;
    const defaults = {
      systems: [],
      phases: [...PUBLIC_SEARCH_PHASES],
      dateFrom: '',
      dateTo: '',
      q: '',
    };
    appliedValues.current = defaults;
    resetFilters(defaults);
    onClear();
  };

  const isSheet = variant === 'sheet';
  const clearButton = canClear ? (
    <BrowseFilterClearButton label="条件をクリア" onClick={handleClear} />
  ) : null;

  const form = (
    <form className={styles.stack} onSubmit={(event) => event.preventDefault()}>
      {isSheet ? (
        clearButton && <div className={styles.sheetActions}>{clearButton}</div>
      ) : (
        <BrowsePanelHeader
          id={titleId}
          title="絞り込み"
          actions={clearButton}
        />
      )}
      <div>
        <label htmlFor={keywordId} className={styles.srOnly}>
          キーワード
        </label>
        <Input
          id={keywordId}
          type="search"
          enterKeyHint="search"
          focusStyle="field"
          size="lg"
          prefix={<MagnifyingGlass size={18} aria-hidden="true" />}
          placeholder="セッション名・募集文・シナリオ名"
          {...register('q')}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            void handleApply(true);
          }}
        />
      </div>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>状態</legend>
        {PUBLIC_SEARCH_PHASES.map((phase) => (
          <Checkbox
            key={phase}
            checked={draft.phases.includes(phase)}
            className={styles.phaseOption}
            onCheckedChange={({ checked }) => {
              const phases = getValues('phases');
              setValue(
                'phases',
                PUBLIC_SEARCH_PHASES.filter((value) =>
                  value === phase ? checked === true : phases.includes(value),
                ),
              );
              void handleApply();
            }}
          >
            <span className={styles.phaseLabel}>
              <span>{SessionPhases[phase].label}</span>
              <span className={styles.hint}>{PHASE_HINTS[phase]}</span>
            </span>
          </Checkbox>
        ))}
      </fieldset>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>ゲームシステム</legend>
        <div className={styles.systems}>
          {systems.map(({ systemId, name }) => (
            <Chip
              key={systemId}
              label={name}
              selected={draft.systems.includes(systemId)}
              onClick={() => {
                const selectedSystems = getValues('systems');
                setValue(
                  'systems',
                  selectedSystems.includes(systemId)
                    ? selectedSystems.filter((value) => value !== systemId)
                    : [...selectedSystems, systemId],
                );
                void handleApply();
              }}
            />
          ))}
        </div>
      </fieldset>
      <fieldset
        className={styles.fieldset}
        aria-describedby={
          dateError ? `${dateHintId} ${dateErrorId}` : dateHintId
        }
      >
        <legend className={styles.legend}>開催日</legend>
        {DATE_FIELDS.map(({ name, label, accessibleLabel }) => {
          const inputId = `${id}-${name}`;
          const labelId = `${inputId}-label`;
          return (
            <div key={name} className={styles.dateRow}>
              <label
                id={labelId}
                htmlFor={inputId}
                className={styles.dateLabel}
              >
                <span className={styles.srOnly}>{accessibleLabel} </span>
                {label}
              </label>
              <DatePicker
                key={datePickerKey}
                ids={{ input: () => inputId, label: () => labelId }}
                name={name}
                invalid={!isNil(dateError)}
                focusStyle="field"
                portalled={!isSheet}
                value={toDatePickerValue(draft[name])}
                onValueChange={({ valueAsString }) => {
                  setValue(name, valueAsString[0] ?? '');
                  void handleApply();
                }}
              />
            </div>
          );
        })}
        <p id={dateHintId} className={styles.dateHint}>
          日程が未定の募集は、開催日を指定すると外れます
        </p>
        {dateError && (
          <p id={dateErrorId} role="alert" className={styles.dateError}>
            {dateError}
          </p>
        )}
      </fieldset>
    </form>
  );

  return isSheet ? (
    form
  ) : (
    <BrowsePanel aria-labelledby={titleId}>{form}</BrowsePanel>
  );
};
