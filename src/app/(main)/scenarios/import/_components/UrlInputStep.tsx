'use client';

import { type RefObject, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  DownloadSimple,
  SpinnerGap,
  WarningCircle,
} from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { parseScenarioUrlAction } from '../actions';
import { SCENARIO_PARSE_FAILED_MESSAGE } from '../parseFailedMessage';
import { type UrlInputValues, urlInputSchema } from './schema';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';

import type { ParsedScenario } from '@/lib/scenario-fetcher';

/** URL の段階に戻ったときにフォーカスを移す先 */
export const IMPORT_URL_TITLE_ID = 'import-url-title';
const urlHintId = 'import-url-hint';
const urlErrorId = 'import-url-error';

type UrlInputStepProps = {
  onParsed: (data: ParsedScenario) => void;
  initialUrl: string | undefined;
  isAutoParsing: boolean;
  autoParseError: string | null;
  errorRef: RefObject<HTMLDivElement | null>;
};

export const UrlInputStep = ({
  onParsed,
  initialUrl,
  isAutoParsing,
  autoParseError,
  errorRef,
}: UrlInputStepProps) => {
  const [isPending, startTransition] = useTransition();
  const isLoading = isPending || isAutoParsing;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<UrlInputValues>({
    resolver: zodResolver(urlInputSchema),
    defaultValues: { url: initialUrl ?? '' },
  });

  const urlError = errors.url;

  const onSubmit = (data: UrlInputValues) => {
    startTransition(async () => {
      try {
        const result = await parseScenarioUrlAction(data.url);
        if (!result.success) {
          setError('url', { message: result.error.message });
          return;
        }
        onParsed(result.data);
      } catch {
        setError('url', { message: SCENARIO_PARSE_FAILED_MESSAGE });
      }
    });
  };

  return (
    <section
      className={styles.urlStep_card}
      aria-labelledby={IMPORT_URL_TITLE_ID}
    >
      <div className={styles.urlStep_intro}>
        <h2
          id={IMPORT_URL_TITLE_ID}
          tabIndex={-1}
          className={styles.urlStep_title}
        >
          配布ページの URL を貼ってください
        </h2>
        <p className={styles.urlStep_description}>
          シナリオ名・作者・人数・時間を読み取り、登録フォームに入れます。登録の前に内容を確かめられます。
        </p>
      </div>

      {autoParseError && (
        <div
          ref={errorRef}
          role="alert"
          tabIndex={-1}
          data-testid="auto-parse-error"
          className={styles.urlStep_autoParseError}
        >
          <WarningCircle size={18} weight="fill" aria-hidden="true" />
          <span>{autoParseError}</span>
        </div>
      )}

      {isAutoParsing && (
        <output className={styles.urlStep_loading}>
          <SpinnerGap
            size={24}
            className={styles.urlStep_spinner}
            aria-hidden="true"
          />
          <span>URLを解析中...</span>
        </output>
      )}

      <form className={styles.urlStep_form} onSubmit={handleSubmit(onSubmit)}>
        <FormField
          id="url"
          label="シナリオURL"
          required
          requiredText="必須"
          hint="BOOTH か TALTO のページの URL を、アドレスバーからそのまま貼れます。"
          hintId={urlHintId}
          error={urlError}
          errorId={urlErrorId}
        >
          <Input
            id="url"
            type="url"
            size="form"
            focusStyle="field"
            aria-required="true"
            aria-invalid={Boolean(urlError)}
            aria-describedby={
              urlError ? `${urlHintId} ${urlErrorId}` : urlHintId
            }
            {...register('url')}
            placeholder="https://booth.pm/ja/items/... または https://talto.cc/projects/..."
            disabled={isLoading}
          />
        </FormField>

        <Button
          className={styles.urlStep_submit}
          type="submit"
          status="primary"
          disabled={isLoading}
          loading={isLoading}
          loadingText="解析中..."
        >
          <DownloadSimple size={18} aria-hidden="true" />
          読み込む
        </Button>
      </form>

      <hr className={styles.urlStep_divider} />
      <div className={styles.urlStep_manual}>
        <p>配布ページがないシナリオは、手で入力して登録します。</p>
        {isLoading ? (
          <Button variant="ghost" status="secondary" disabled>
            手動で入力する場合はこちら
          </Button>
        ) : (
          <Button variant="ghost" status="secondary" asChild>
            <Link href="/scenarios/new">手動で入力する場合はこちら</Link>
          </Button>
        )}
      </div>
    </section>
  );
};
