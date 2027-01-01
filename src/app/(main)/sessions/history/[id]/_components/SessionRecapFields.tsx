import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { isNil } from 'ramda';

import { SESSION_RECAP_MAX_LENGTH, type SessionRecapValues } from '../schema';
import * as styles from './styles';

import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { Textarea } from '@/components/elements/textarea';

type SessionRecapFieldsProps = {
  /** 保存を待つ間は、書き換えられないようにする */
  readOnly?: boolean;
};

/** 結果と振り返りの入力欄。完了のダイアログと、履歴の詳細での編集が、FormProvider の中で使う。 */
export const SessionRecapFields = ({
  readOnly = false,
}: SessionRecapFieldsProps) => {
  const {
    control,
    register,
    setFocus,
    formState: { errors },
  } = useFormContext<SessionRecapValues>();
  const fieldId = useId();
  const resultId = `${fieldId}-result`;
  const resultCountId = `${resultId}-count`;
  const resultErrorId = `${resultId}-error`;
  const bodyId = `${fieldId}-body`;
  const bodyCountId = `${bodyId}-count`;
  const bodyErrorId = `${bodyId}-error`;
  const [result, body] = useWatch({ control, name: ['result', 'body'] });

  return (
    <>
      <FormField
        id={resultId}
        label="結果"
        labelAside={
          <span id={resultCountId} className={styles.recapFields_count}>
            {result.length} / {SESSION_RECAP_MAX_LENGTH.result}
          </span>
        }
        error={errors.result}
        errorId={resultErrorId}
      >
        <Input
          {...register('result')}
          id={resultId}
          focusStyle="field"
          placeholder="例: 全員生還"
          enterKeyHint="next"
          onKeyDown={(event) => {
            // 書きかけのまま送信されるのを防ぐ。完了は取り消せない
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            setFocus('body');
          }}
          readOnly={readOnly}
          aria-invalid={!isNil(errors.result)}
          aria-describedby={
            isNil(errors.result)
              ? resultCountId
              : `${resultCountId} ${resultErrorId}`
          }
        />
      </FormField>
      <FormField
        id={bodyId}
        label="振り返り"
        labelAside={
          <span id={bodyCountId} className={styles.recapFields_count}>
            {body.length} / {SESSION_RECAP_MAX_LENGTH.body}
          </span>
        }
        error={errors.body}
        errorId={bodyErrorId}
      >
        <Textarea
          {...register('body')}
          id={bodyId}
          focusStyle="field"
          rows={5}
          placeholder="例: 終点の駅での判断がとても良かったです。次回も今回の探索者をそのまま使えます"
          readOnly={readOnly}
          aria-invalid={!isNil(errors.body)}
          aria-describedby={
            isNil(errors.body) ? bodyCountId : `${bodyCountId} ${bodyErrorId}`
          }
        />
      </FormField>
    </>
  );
};

export type { SessionRecapFieldsProps };
