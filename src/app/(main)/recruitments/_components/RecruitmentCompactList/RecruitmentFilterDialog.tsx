'use client';

import { useEffect, useReducer } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { equals } from 'ramda';

import { RecruitmentFilterFields } from '../RecruitmentFilters/RecruitmentFilterFields';
import {
  DEFAULT_SEARCH_FORM_VALUES,
  type SearchFormValues,
  searchFormSchema,
} from '../RecruitmentFilters/schema';
import * as styles from '../RecruitmentFilters/styles';

import { FilterDialog } from '@/components/blocks/FilterDialog';

import type { ReactNode } from 'react';
import type { RecruitmentFiltersProps } from '../RecruitmentFilters';

type RecruitmentFilterDialogProps = Pick<
  RecruitmentFiltersProps,
  'systems' | 'isLoggedIn' | 'values'
> & {
  totalCount: number | undefined;
  queryLengthAlert: ReactNode;
  /** 検証に通った下書きを、適用中の条件から変えたときだけ渡す。反映できたら親が閉じる */
  onApply: (next: SearchFormValues) => void;
  /** 条件を変えずに適用したときに呼ぶ */
  onClose: () => void;
};

/** 選ぶ順番の違いを除いて比べるために、並びをそろえる。 */
const normalize = ({
  systems,
  phases,
  dateFrom,
  dateTo,
  following,
  q,
}: SearchFormValues) => ({
  systems: [...systems].sort(),
  phases: [...phases].sort(),
  dateFrom: dateFrom ?? '',
  dateTo: dateTo ?? '',
  following,
  q,
});

/**
 * 縮めた一覧に重ねて、募集の条件をまとめて決めてから反映する。
 *
 * 下書きはこの部品のフォームだけが持つ。親は開いている間だけ描画し、
 * 適用せずに閉じると下書きも消える。
 */
export const RecruitmentFilterDialog = ({
  systems,
  isLoggedIn,
  values,
  totalCount,
  queryLengthAlert,
  onApply,
  onClose,
}: RecruitmentFilterDialogProps) => {
  const methods = useForm<SearchFormValues>({
    resolver: zodResolver(searchFormSchema),
    // 開いている間に戻る・進むで条件が変わったら、その条件に合わせ直す
    values,
  });
  const {
    getValues,
    reset,
    trigger,
    watch,
    formState: { errors, defaultValues },
  } = methods;
  const [resetCount, countReset] = useReducer((count: number) => count + 1, 0);
  const dateError = errors.dateFrom?.message;

  // URL から受け付けられない条件で来たときは、直す欄が分かるように開いた時点で知らせる
  useEffect(() => {
    if (!searchFormSchema.safeParse(getValues()).success) void trigger();
  }, [getValues, trigger]);

  const isChanged = (draft: SearchFormValues) =>
    !equals(normalize(draft), normalize(values));

  const handleApply = methods.handleSubmit((next) => {
    // 同じ条件を反映すると、「戻る」で画面の変わらない履歴が増える
    if (isChanged(next)) onApply(next);
    else onClose();
  });

  const handleReset = () => {
    reset(DEFAULT_SEARCH_FORM_VALUES);
    countReset();
  };

  return (
    <FilterDialog
      totalCount={totalCount}
      isDirty={isChanged(watch())}
      feedback={queryLengthAlert}
      onReset={handleReset}
      onApply={() => void handleApply()}
    >
      <form
        className={styles.stack}
        onSubmit={(event) => event.preventDefault()}
      >
        <FormProvider {...methods}>
          <RecruitmentFilterFields
            systems={systems}
            isLoggedIn={isLoggedIn}
            keywordError={errors.q?.message}
            dateError={dateError}
            // defaultValues は適用中の条件に合わせ直した時点で変わる。入力途中の日付の文字を残さない
            datePickerKey={`${JSON.stringify(defaultValues)}:${resetCount}`}
            portalled
            optionSurface="subtle"
            onSelect={() => {
              // 範囲のエラーは適用したときに出し、直したらその場で消す
              if (dateError) void trigger();
            }}
            onKeywordEnter={() => void handleApply()}
          />
        </FormProvider>
      </form>
    </FilterDialog>
  );
};
