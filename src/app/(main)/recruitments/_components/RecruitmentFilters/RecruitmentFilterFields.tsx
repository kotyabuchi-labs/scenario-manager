'use client';

import { useEffect, useId, useRef } from 'react';
import { useFormContext } from 'react-hook-form';
import { MagnifyingGlass } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { FOLLOWING_LABEL } from './activeFilters';
import * as styles from './styles';

import { PUBLIC_SEARCH_PHASES } from '@/app/(main)/sessions/publicSearchPhases';
import { Chip } from '@/components/elements/Chip';
import { Checkbox } from '@/components/elements/checkbox';
import { DatePicker, parseDate } from '@/components/elements/date-picker';
import { Input } from '@/components/elements/input';
import { SessionPhases } from '@/db/enum';

import type { Key } from 'react';
import type { ScenarioSystem } from '@/app/(main)/sessions/interface';
import type { SearchFormValues } from './schema';

type RecruitmentFilterFieldsProps = {
  systems: readonly Pick<ScenarioSystem, 'systemId' | 'name'>[];
  /** 「フォロー中の主催者」を出すか。フォローはログインした人だけができる */
  isLoggedIn: boolean;
  keywordError: string | undefined;
  dateError: string | undefined;
  /** 変えると、DatePicker が保持する入力欄の表示文字列を初期化する */
  datePickerKey: Key;
  /** カレンダーを body の直下に出すか */
  portalled: boolean;
  /** 「状態」と「主催者」の行の地。白い面に置くときは subtle にして、行を見分けられるようにする */
  optionSurface: styles.OptionSurface;
  /** 状態・主催者・ゲームシステム・開催日を選んだあとに呼ぶ */
  onSelect: () => void;
  /** キーワード欄で Enter を押したときに呼ぶ */
  onKeywordEnter: () => void;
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

/** 募集の条件の入力欄。フォームは親の FormProvider から受け取り、いつ反映するかも親が決める。 */
export const RecruitmentFilterFields = ({
  systems,
  isLoggedIn,
  keywordError,
  dateError,
  datePickerKey,
  portalled,
  optionSurface,
  onSelect,
  onKeywordEnter,
}: RecruitmentFilterFieldsProps) => {
  const {
    register,
    getValues,
    setValue,
    trigger,
    watch,
    formState: { submitCount },
  } = useFormContext<SearchFormValues>();
  const draft = watch();
  const id = useId();
  const keywordId = `${id}-keyword`;
  const keywordErrorId = `${id}-keyword-error`;
  const dateHintId = `${id}-date-hint`;
  const dateErrorId = `${id}-date-error`;
  const keywordErrorRef = useRef<HTMLParagraphElement>(null);
  const dateErrorRef = useRef<HTMLParagraphElement>(null);

  // 欄がスクロールで隠れたまま送信すると、何も起きないように見えるため、エラーを見える位置まで送る。
  useEffect(() => {
    if (submitCount === 0) return;
    const firstError = keywordErrorRef.current ?? dateErrorRef.current;
    firstError?.scrollIntoView?.({ block: 'nearest' });
  }, [submitCount]);

  return (
    <>
      <div className={styles.keyword}>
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
          aria-invalid={!isNil(keywordError)}
          aria-describedby={isNil(keywordError) ? undefined : keywordErrorId}
          {...register('q', {
            onChange: () => {
              // エラーは反映しようとしたときに出し、直したらその場で消す
              if (!isNil(keywordError)) void trigger('q');
            },
          })}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            onKeywordEnter();
          }}
        />
        {keywordError && (
          <p
            ref={keywordErrorRef}
            id={keywordErrorId}
            role="alert"
            className={styles.fieldError}
          >
            {keywordError}
          </p>
        )}
      </div>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>状態</legend>
        {PUBLIC_SEARCH_PHASES.map((phase) => (
          <Checkbox
            key={phase}
            checked={draft.phases.includes(phase)}
            className={styles.checkOption({ surface: optionSurface })}
            onCheckedChange={({ checked }) => {
              const phases = getValues('phases');
              setValue(
                'phases',
                PUBLIC_SEARCH_PHASES.filter((value) =>
                  value === phase ? checked === true : phases.includes(value),
                ),
              );
              onSelect();
            }}
          >
            <span className={styles.phaseLabel}>
              <span>{SessionPhases[phase].label}</span>
              <span className={styles.hint}>{PHASE_HINTS[phase]}</span>
            </span>
          </Checkbox>
        ))}
      </fieldset>
      {isLoggedIn ? (
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>主催者</legend>
          <Checkbox
            checked={draft.following}
            className={styles.checkOption({ surface: optionSurface })}
            onCheckedChange={({ checked }) => {
              setValue('following', checked === true);
              onSelect();
            }}
          >
            {FOLLOWING_LABEL}
          </Checkbox>
        </fieldset>
      ) : null}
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
                onSelect();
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
              <DatePicker
                key={datePickerKey}
                ids={{ input: () => inputId, label: () => labelId }}
                name={name}
                invalid={!isNil(dateError)}
                focusStyle="field"
                portalled={portalled}
                value={toDatePickerValue(draft[name])}
                onValueChange={({ value: [date] }) => {
                  // valueAsString は表示用の形（2026/12/20）なので、検索条件には使わない
                  setValue(name, date?.toString() ?? '');
                  onSelect();
                }}
              />
              <label
                id={labelId}
                htmlFor={inputId}
                className={styles.dateLabel}
              >
                <span className={styles.srOnly}>{accessibleLabel} </span>
                {label}
              </label>
            </div>
          );
        })}
        <p id={dateHintId} className={styles.dateHint}>
          日程が未定の募集は、開催日を指定すると外れます
        </p>
        {dateError && (
          <p
            ref={dateErrorRef}
            id={dateErrorId}
            role="alert"
            className={styles.fieldError}
          >
            {dateError}
          </p>
        )}
      </fieldset>
    </>
  );
};
