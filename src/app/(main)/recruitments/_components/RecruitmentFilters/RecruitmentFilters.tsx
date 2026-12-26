'use client';

import { useCallback, useEffect, useId, useReducer, useRef } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { equals } from 'ramda';

import { getRecruitmentFilterChips } from './activeFilters';
import { RecruitmentFilterFields } from './RecruitmentFilterFields';
import {
  DEFAULT_SEARCH_FORM_VALUES,
  type SearchFormValues,
  searchFormSchema,
} from './schema';
import * as styles from './styles';

import {
  BrowseFilterClearButton,
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';

import type { ScenarioSystem } from '@/app/(main)/sessions/interface';

export type RecruitmentFiltersProps = {
  systems: readonly Pick<ScenarioSystem, 'systemId' | 'name'>[];
  isLoggedIn: boolean;
  values: SearchFormValues;
  onChange: (next: SearchFormValues) => boolean;
  onClear: () => void;
  variant?: 'panel' | 'sheet';
};

/** 募集の条件を編集し、検証に通った操作をその場で反映する。 */
export const RecruitmentFilters = ({
  systems,
  isLoggedIn,
  values,
  onChange,
  onClear,
  variant = 'panel',
}: RecruitmentFiltersProps) => {
  const titleId = useId();
  const receivedValues = useRef<SearchFormValues | null>(null);
  const appliedValues = useRef(values);
  const revision = useRef(0);
  const [datePickerKey, resetDatePickers] = useReducer(
    (key: number) => key + 1,
    0,
  );
  const methods = useForm<SearchFormValues>({
    resolver: zodResolver(searchFormSchema),
    defaultValues: values,
  });
  const {
    getValues,
    reset,
    trigger,
    watch,
    formState: { errors },
  } = methods;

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

  const handleApply = async (includeKeyword = false) => {
    const currentRevision = ++revision.current;
    // キーワードを確定しない操作は、書きかけのキーワードの長さで止めない
    const isValid = await trigger(includeKeyword ? undefined : 'dateFrom');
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
    appliedValues.current = DEFAULT_SEARCH_FORM_VALUES;
    resetFilters(DEFAULT_SEARCH_FORM_VALUES);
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
      <FormProvider {...methods}>
        <RecruitmentFilterFields
          systems={systems}
          isLoggedIn={isLoggedIn}
          keywordError={errors.q?.message}
          dateError={errors.dateFrom?.message}
          datePickerKey={datePickerKey}
          portalled={!isSheet}
          optionSurface="card"
          onSelect={() => void handleApply()}
          onKeywordEnter={() => void handleApply(true)}
        />
      </FormProvider>
    </form>
  );

  return isSheet ? (
    form
  ) : (
    <BrowsePanel aria-labelledby={titleId}>{form}</BrowsePanel>
  );
};
