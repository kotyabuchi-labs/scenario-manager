'use client';

import { useId, useMemo } from 'react';
import {
  type FieldErrors,
  useController,
  useForm,
  useWatch,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isNil } from 'ramda';

import {
  VIDEO_TITLE_MAX_LENGTH,
  type VideoFormInput,
  videoFormSchema,
} from '../schema';
import * as styles from './styles';

import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { Select } from '@/components/elements/select';
import { Switch } from '@/components/elements/switch';
import { formatSessionDateLong } from '@/lib/sessionSchedule';

import type { RegistrableSession } from '../interface';

type VideoFormProps = {
  /** フォームの外に置いた送信ボタンと結ぶ ID */
  id: string;
  sessions: RegistrableSession[];
  /** 最初に入れておく内容。入れ替えるときは key を変えて作り直す */
  initialValues: VideoFormInput;
  /** サーバーが URL を受け付けなかった理由 */
  urlError: string | null;
  /** 書いたままの入力を渡す。登録に失敗したとき、同じ内容を戻せるようにするため */
  onSubmit: (input: VideoFormInput) => void;
};

const toSessionItem = ({
  gameSessionId,
  sessionName,
  schedule,
}: RegistrableSession) => ({
  value: gameSessionId,
  label: sessionName,
  ...(isNil(schedule)
    ? {}
    : { description: formatSessionDateLong(schedule.date) }),
});

/** プレイ動画の URL・タイトル・セッション・ネタバレの入力欄。 */
export const VideoForm = ({
  id,
  sessions,
  initialValues,
  urlError,
  onSubmit,
}: VideoFormProps) => {
  const fieldId = useId();
  const urlId = `${fieldId}-url`;
  const urlErrorId = `${urlId}-error`;
  const titleId = `${fieldId}-title`;
  const titleCountId = `${titleId}-count`;
  const titleErrorId = `${titleId}-error`;
  const spoilerId = `${fieldId}-spoiler`;
  const spoilerLabelId = `${spoilerId}-label`;
  const serverErrors = useMemo<FieldErrors<VideoFormInput>>(
    () =>
      isNil(urlError)
        ? {}
        : { videoUrl: { type: 'server', message: urlError } },
    [urlError],
  );
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<VideoFormInput>({
    resolver: zodResolver(videoFormSchema, undefined, { raw: true }),
    defaultValues: initialValues,
    errors: serverErrors,
  });
  const title = useWatch({ control, name: 'title' });
  const { field: session } = useController({ control, name: 'sessionId' });
  const { field: spoiler } = useController({ control, name: 'spoiler' });

  const sessionItems = sessions.map(toSessionItem);

  return (
    <form
      id={id}
      onSubmit={handleSubmit((input) => onSubmit(input))}
      className={styles.videoForm}
      noValidate
    >
      <FormField
        id={urlId}
        label="YouTube かニコニコ動画の URL"
        required
        error={errors.videoUrl}
        errorId={urlErrorId}
      >
        <Input
          {...register('videoUrl')}
          id={urlId}
          type="url"
          size="form"
          focusStyle="field"
          placeholder="例: https://www.youtube.com/watch?v=…"
          aria-required="true"
          aria-invalid={!isNil(errors.videoUrl)}
          aria-describedby={isNil(errors.videoUrl) ? undefined : urlErrorId}
        />
      </FormField>
      <FormField
        id={titleId}
        label="タイトル"
        required
        error={errors.title}
        errorId={titleErrorId}
      >
        <Input
          {...register('title')}
          id={titleId}
          size="form"
          focusStyle="field"
          placeholder="例: 【CoC】深海より還る声 前編"
          aria-required="true"
          aria-invalid={!isNil(errors.title)}
          aria-describedby={
            isNil(errors.title)
              ? titleCountId
              : `${titleCountId} ${titleErrorId}`
          }
        />
        <span
          id={titleCountId}
          className={styles.videoForm_titleCount}
          data-invalid={!isNil(errors.title)}
        >
          {title.trim().length} / {VIDEO_TITLE_MAX_LENGTH}
        </span>
      </FormField>
      <FormField label="セッション" required>
        <Select
          aria-label="セッション"
          items={sessionItems}
          value={[session.value]}
          valueNote={
            sessionItems.find(({ value }) => value === session.value)
              ?.description
          }
          onValueChange={({ value }) => {
            const [sessionId] = value;
            if (!isNil(sessionId)) session.onChange(sessionId);
          }}
          size="lg"
          focusStyle="field"
        />
      </FormField>
      <div className={styles.videoForm_spoiler}>
        <label
          id={spoilerLabelId}
          htmlFor={spoilerId}
          className={styles.videoForm_spoilerLabel}
        >
          ネタバレあり
        </label>
        <Switch
          checked={spoiler.value}
          onCheckedChange={({ checked }) => spoiler.onChange(checked)}
          ariaLabelledBy={spoilerLabelId}
          inputId={spoilerId}
          role="switch"
        />
      </div>
    </form>
  );
};

export type { VideoFormProps };
