'use client';

import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from 'react';
import { flushSync } from 'react-dom';
import { useForm } from 'react-hook-form';
import { RadioGroup } from '@ark-ui/react/radio-group';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  Bug,
  ChatCircle,
  Check,
  Clock,
  CursorClick,
  GlobeHemisphereEast,
  Lightbulb,
  LockSimple,
  PaperPlaneTilt,
} from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { equals, isNil } from 'ramda';
import { ulid } from 'ulid';

import { DuplicatePostAlert } from './DuplicatePostAlert';
import { ElementField } from './ElementField';
import { ElementPicker } from './elementPicker/ElementPicker';
import {
  createFeedbackDraft,
  getFeedbackDraftNote,
  parseFeedbackDraft,
} from './feedbackDraft';
import {
  EDIT_FAILED_MESSAGE,
  EDIT_UNCONFIRMED_MESSAGE,
  POST_FAILED_MESSAGE,
  POST_UNCONFIRMED_MESSAGE,
} from './messages';
import { ScreenshotField } from './ScreenshotField';
import { type FeedbackFormValues, feedbackFormSchema } from './schema';
import * as styles from './styles';
import { toFeedbackPostForm } from './toFeedbackPostForm';
import { useElementAttachment } from './useElementAttachment';

import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { Textarea } from '@/components/elements/textarea';
import { FeedbackCategories } from '@/db/enum';
import { useFormDraft } from '@/hooks/useFormDraft';
import { api } from '@/lib/api/client';
import { readResult } from '@/lib/api/readResult';
import { save } from '@/lib/api/save';
import { confirmRepeatableSave, confirmSave } from '@/lib/confirmSave';
import { isLoginExpired } from '@/lib/saveFailureMessage';
import { sendNewRow } from '@/lib/sendNewRow';

import type { ReactNode } from 'react';
import type { DuplicatePost } from '@/app/(main)/feedback/adapter';
import type { DescribedElement } from './elementPicker/describeElement';

const CATEGORY_FIELDS = {
  [FeedbackCategories.BUG.value]: {
    Icon: Bug,
    title: '例: 募集一覧でシステムを2つ選ぶと、1件も出なくなる',
    description:
      '例: スマホで募集一覧を開き、システムで「クトゥルフ神話TRPG」と「エモクロアTRPG」を選ぶと、何も出なくなりました。',
  },
  [FeedbackCategories.FEATURE.value]: {
    Icon: Lightbulb,
    title: '例: スマホで募集を絞り込みたい',
    description:
      '例: 外出先で、遊べるシステムと曜日に合う募集だけを探したいです。',
  },
  [FeedbackCategories.UI_UX.value]: {
    Icon: CursorClick,
    title: '例: 日程を確定するボタンが見つけにくい',
    description: '例: 候補を選んだあと、どこを押せば確定できるのか迷いました。',
  },
  [FeedbackCategories.OTHER.value]: {
    Icon: ChatCircle,
    title: '例: 友だちに紹介するページがほしい',
    description: '例: 気になったこと・思いついたことを自由に書いてください。',
  },
};

const DEFAULT_VALUES: FeedbackFormValues = {
  category: FeedbackCategories.FEATURE.value,
  title: '',
  description: '',
};

/** 内容が同じ投稿か。equals はファイルの中身の違いを見分けないので、画像は同じファイルかで比べる */
const isSamePost = (first: FeedbackFormValues, second: FeedbackFormValues) =>
  equals(first, second) &&
  first.screenshot === second.screenshot &&
  first.element?.image === second.element?.image;

type EditTarget = Pick<
  FeedbackFormValues,
  'category' | 'title' | 'description'
> & {
  feedbackId: string;
};

type FeedbackModalProps = {
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  /** 送信が成功したあとに呼ぶ（一覧の再取得など、呼び出し側の後処理） */
  onSuccess?: () => void;
  trigger?: ReactNode;
  editTarget?: EditTarget;
};

export const FeedbackModal = ({
  open,
  onOpenChange,
  onSuccess,
  trigger,
  editTarget,
}: FeedbackModalProps) => {
  const router = useRouter();
  const isEditMode = !isNil(editTarget);
  const formId = useId();
  const elementStatusId = useId();
  const titleId = `${formId}-title`;
  const descriptionId = `${formId}-description`;
  const publicationNoticeId = `${formId}-publication`;
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | DuplicatePost | null>(
    null,
  );
  /** 送れたかどうかが分からない投稿。同じ内容を送り直すときは同じ ID を使い、二重に投稿しない */
  const unconfirmedPost = useRef<{
    id: string;
    data: FeedbackFormValues;
  } | null>(null);
  const unconfirmedEdit = useRef<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  /** 送ったあとに開ける、投稿の ID */
  const [postedId, setPostedId] = useState<string | null>(null);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [isPreparingScreenshot, setIsPreparingScreenshot] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<Element | null>(null);
  const startPickingButtonRef = useRef<HTMLButtonElement>(null);
  const cancelPickingButtonRef = useRef<HTMLButtonElement>(null);
  const removeElementButtonRef = useRef<HTMLButtonElement>(null);
  // 要素を選んだあとにダイアログへ戻ったとき、フォーカスを移すボタン
  const [returnButtonRef, setReturnButtonRef] =
    useState<RefObject<HTMLButtonElement | null> | null>(null);
  const showRateLimit = isRateLimited && !isEditMode && !isSubmitted;
  const showStatus = isSubmitted || showRateLimit;

  useLayoutEffect(() => {
    if (open) openerRef.current = document.activeElement;
  }, [open]);

  useEffect(() => {
    if (!open || isEditMode) return;

    let active = true;
    const check = async () => {
      try {
        const result = await readResult(api.feedback.limit.$get());
        if (active) setIsRateLimited(result.success && result.data.isLimited);
      } catch {
        // レート制限チェックが失敗しても、送信時の判定は有効。
        if (active) setIsRateLimited(false);
      }
    };
    void check();
    return () => {
      active = false;
    };
  }, [open, isEditMode]);

  // 親が毎回新しい関数を渡しても、閉じるタイマーを張り直さないようにする
  const closeAfterEdit = useEffectEvent(() => onOpenChange({ open: false }));

  useEffect(() => {
    // 送信中は閉じるボタンが無効なので、送信が終わってから移す
    if (!open || !showStatus || isPending) return;

    // 開いた後に状態が変わるので、見出しの閉じるボタンにフォーカスを移す。
    closeButtonRef.current?.focus();

    if (!isSubmitted || !isEditMode) return;
    const timer = setTimeout(closeAfterEdit, 2000);
    return () => clearTimeout(timer);
  }, [open, showStatus, isPending, isSubmitted, isEditMode]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    clearErrors,
    reset,
    formState: { errors },
  } = useForm<FeedbackFormValues>({
    resolver: zodResolver(feedbackFormSchema),
    defaultValues: DEFAULT_VALUES,
  });

  const editCategory = editTarget?.category;
  const editTitle = editTarget?.title;
  const editDescription = editTarget?.description;

  useEffect(() => {
    reset({
      category: editCategory ?? DEFAULT_VALUES.category,
      title: editTitle ?? DEFAULT_VALUES.title,
      description: editDescription ?? DEFAULT_VALUES.description,
    });
  }, [editCategory, editTitle, editDescription, reset]);

  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: isEditMode ? `feedback-edit:${editTarget.feedbackId}` : 'feedback',
    parse: parseFeedbackDraft,
    getNote: getFeedbackDraftNote,
    onRestore: ({ values }) => {
      reset(values, { keepDefaultValues: true });
      onOpenChange({ open: true });
    },
  });

  const category = watch('category');
  const screenshot = watch('screenshot');
  const element = watch('element');
  const attachment = useElementAttachment((next) => setValue('element', next));
  // 種類を切り替えても画面が揺れないよう、添付欄はどの種類でも出す
  const canAttach = !isEditMode && !showStatus;
  const isPreparingImage = isPreparingScreenshot || attachment.isPreparing;
  const placeholders = CATEGORY_FIELDS[category];

  const handleScreenshotChange = (file: File | null) => {
    if (isNil(file)) {
      setValue('screenshot', null);
      clearErrors('screenshot');
      return;
    }
    setValue('screenshot', file, { shouldValidate: true });
  };

  const post = async (data: FeedbackFormValues) => {
    const unconfirmed = unconfirmedPost.current;
    const firstId =
      !isNil(unconfirmed) && isSamePost(unconfirmed.data, data)
        ? unconfirmed.id
        : ulid();
    const { id, result } = await sendNewRow(firstId, (feedbackId) =>
      confirmRepeatableSave(() =>
        save(
          api.feedback.$post({ form: toFeedbackPostForm(data, feedbackId) }),
          { refetch: router },
        ),
      ),
    );
    unconfirmedPost.current = result?.success ? null : { id, data };
    if (result?.success) setPostedId(id);
    return result;
  };

  const onSubmit = (data: FeedbackFormValues) => {
    // 送信中に Enter でもう一度送られても、二重に投稿しない
    if (isPending || isPreparingImage) return;
    setServerError(null);

    startTransition(async () => {
      const result = isEditMode
        ? await confirmSave(
            unconfirmedEdit,
            JSON.stringify([editTarget.feedbackId, data]),
            (isResend) =>
              save(
                api.feedback[':feedbackId'].$put({
                  param: { feedbackId: editTarget.feedbackId },
                  json: { input: data, isResend },
                }),
                { refetch: router },
              ),
          )
        : await post(data);

      if (isNil(result)) {
        setServerError(
          isEditMode ? EDIT_UNCONFIRMED_MESSAGE : POST_UNCONFIRMED_MESSAGE,
        );
        return;
      }
      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin(
          isEditMode ? EDIT_FAILED_MESSAGE : POST_FAILED_MESSAGE,
          createFeedbackDraft(data),
        );
        return;
      }
      if (!result.success) {
        setServerError(
          'previousPost' in result.error ? result.error : result.error.message,
        );
        return;
      }

      removeDraft();
      setIsSubmitted(true);
      onSuccess?.();
    });
  };

  const handleClose = () => onOpenChange({ open: false });

  const handleDialogOpenChange = (details: { open: boolean }) => {
    // Ark の Drawer は、こちらから隠したときも閉じ終わりに通知する。選ぶ間は閉じたことにしない
    if (!attachment.isPicking) onOpenChange(details);
  };

  const handleExitComplete = () => {
    // 要素を選ぶ間は隠しているだけなので、書きかけの内容を残す
    if (attachment.isPicking) return;
    setReturnButtonRef(null);
    attachment.handleRemove();
    reset();
    setServerError(null);
    setIsSubmitted(false);
    setPostedId(null);
    setIsRateLimited(false);
  };

  const handleStartPicking = () => {
    setReturnButtonRef(startPickingButtonRef);
    attachment.handleStart();
  };

  const handleCancelPicking = () => attachment.handleCancel();

  const handlePick = (picked: DescribedElement) => {
    setReturnButtonRef(removeElementButtonRef);
    attachment.handlePick(picked);
  };

  const handleRemoveElement = () => {
    // 押したボタンは消えるので、代わりに出る入口のボタンにフォーカスを移す
    flushSync(attachment.handleRemove);
    startPickingButtonRef.current?.focus();
  };

  const getInitialFocus = () => returnButtonRef?.current ?? null;

  // 要素を選ぶと、直前のフォーカスが案内のボタンに変わるので、戻り先を自分で決める
  const getFinalFocus = () => {
    if (attachment.isPicking) return cancelPickingButtonRef.current;
    const opener = openerRef.current;
    return !isNil(returnButtonRef) && opener instanceof HTMLElement
      ? opener
      : null;
  };

  const statusClassName = isSubmitted
    ? styles.successMessage
    : showRateLimit
      ? styles.rateLimitMessage
      : styles.emptyStatus;
  const feedbackLink = (
    <Link
      href="/feedback"
      className={styles.feedbackLink}
      aria-disabled={isPending || undefined}
      onNavigate={(event) => {
        if (isPending) {
          event.preventDefault();
          return;
        }
        handleClose();
      }}
    >
      みんなのフィードバックを見る <ArrowRight size={14} aria-hidden />
    </Link>
  );
  const footer = showStatus ? null : (
    <>
      <ModalDismissButton disabled={isPending} onClick={handleClose}>
        キャンセル
      </ModalDismissButton>
      <Button
        type="submit"
        status="primary"
        size="md"
        disabled={isPreparingImage}
        aria-describedby={attachment.isPreparing ? elementStatusId : undefined}
        loading={isPending}
        loadingText={isEditMode ? '更新中...' : '送信中...'}
        prefix={
          isEditMode ? undefined : <PaperPlaneTilt size={16} aria-hidden />
        }
        form={formId}
      >
        {isEditMode ? '更新する' : '送信する'}
      </Button>
    </>
  );

  return (
    <Modal
      open={open && !attachment.isPicking}
      onOpenChange={handleDialogOpenChange}
      dismissible={!isPending}
      onExitComplete={handleExitComplete}
      title={isEditMode ? 'フィードバックを編集' : 'フィードバックを送る'}
      trigger={trigger}
      outside={
        open && attachment.isPicking ? (
          <ElementPicker
            onPick={handlePick}
            onCancel={handleCancelPicking}
            cancelButtonRef={cancelPickingButtonRef}
          />
        ) : null
      }
      footer={footer}
      initialFocus={
        showStatus
          ? 'close'
          : isNil(returnButtonRef)
            ? 'field'
            : getInitialFocus
      }
      finalFocus={getFinalFocus}
      closeButtonRef={closeButtonRef}
      alert={
        showStatus || isNil(serverError) ? null : typeof serverError ===
          'string' ? (
          serverError
        ) : (
          <DuplicatePostAlert
            message={serverError.message}
            previousPost={serverError.previousPost}
          />
        )
      }
      mobileSheet
    >
      <output className={statusClassName}>
        {isSubmitted ? (
          <>
            <span className={styles.successIcon} aria-hidden>
              <Check size={18} weight="bold" />
            </span>
            {isEditMode ? (
              <strong>フィードバックを更新しました。</strong>
            ) : (
              <strong>
                フィードバックを送信しました。ありがとうございます。
              </strong>
            )}
          </>
        ) : showRateLimit ? (
          <>
            <span className={styles.rateLimitIcon} aria-hidden>
              <Clock size={26} />
            </span>
            <strong className={styles.rateLimitTitle}>
              フィードバックを送れるのは1日10件までです。
            </strong>
            <span>明日また送れます。</span>
            {feedbackLink}
          </>
        ) : null}
      </output>
      {isEditMode || isNil(postedId) ? null : (
        <Button
          asChild
          size="md"
          variant="subtle"
          status="secondary"
          className={styles.postedLink}
        >
          <Link href={`/feedback/${postedId}`} onNavigate={handleClose}>
            投稿を見る
          </Link>
        </Button>
      )}
      {!showStatus && (
        <form
          id={formId}
          onSubmit={handleSubmit(onSubmit)}
          className={styles.form}
          noValidate
        >
          <div>
            <RadioGroup.Root
              aria-label="種類"
              name="category"
              value={category}
              onValueChange={({ value }) => {
                const nextCategory =
                  feedbackFormSchema.shape.category.safeParse(value);
                if (nextCategory.success) {
                  setValue('category', nextCategory.data);
                }
              }}
              className={styles.categoryGrid}
            >
              {Object.values(FeedbackCategories).map(({ value, label }) => {
                const { Icon } = CATEGORY_FIELDS[value];
                return (
                  <RadioGroup.Item
                    key={value}
                    value={value}
                    className={styles.categoryTile}
                  >
                    <Icon
                      size={22}
                      weight={category === value ? 'bold' : 'regular'}
                      aria-hidden="true"
                    />
                    <RadioGroup.ItemText>{label}</RadioGroup.ItemText>
                    <RadioGroup.ItemHiddenInput />
                  </RadioGroup.Item>
                );
              })}
            </RadioGroup.Root>
            <FieldError error={errors.category} />
          </div>

          <FormField
            id={titleId}
            label="タイトル"
            required
            error={errors.title}
          >
            <Input
              id={titleId}
              size="lg"
              focusStyle="field"
              {...register('title')}
              placeholder={placeholders.title}
              maxLength={100}
              required
              aria-invalid={!isNil(errors.title)}
            />
          </FormField>

          <FormField
            id={descriptionId}
            label="詳細"
            required
            error={errors.description}
          >
            <Textarea
              id={descriptionId}
              focusStyle="field"
              {...register('description')}
              placeholder={placeholders.description}
              rows={5}
              maxLength={2000}
              required
              aria-invalid={!isNil(errors.description)}
              aria-describedby={isEditMode ? undefined : publicationNoticeId}
            />
          </FormField>

          {canAttach && (
            <div className={styles.attachments}>
              <ScreenshotField
                value={screenshot}
                onChange={handleScreenshotChange}
                onReject={() =>
                  setError('screenshot', {
                    message: 'PNG・JPEG・WebP 形式の画像を選んでください',
                  })
                }
                onPreparingChange={setIsPreparingScreenshot}
                error={errors.screenshot}
                disabled={isPending}
              />
              <ElementField
                value={element}
                isPreparing={attachment.isPreparing}
                statusId={elementStatusId}
                onStart={handleStartPicking}
                onRemove={handleRemoveElement}
                startButtonRef={startPickingButtonRef}
                removeButtonRef={removeElementButtonRef}
                disabled={isPending || isPreparingScreenshot}
              />
            </div>
          )}

          {!isEditMode && (
            <>
              <ul aria-label="送る内容の公開範囲" className={styles.disclosure}>
                <li id={publicationNoticeId} className={styles.disclosure_row}>
                  <Badge
                    size="sm"
                    variant="info"
                    icon={<GlobeHemisphereEast aria-hidden />}
                  >
                    全体に公開
                  </Badge>
                  タイトル・詳細・スクリーンショット
                </li>
                <li className={styles.disclosure_row}>
                  <Badge
                    size="sm"
                    variant="subtle"
                    icon={<LockSimple aria-hidden />}
                  >
                    運営だけに公開
                  </Badge>
                  ページのURL・ブラウザ・選んだ要素と周りの画面
                </li>
              </ul>
              <div className={styles.listLink}>{feedbackLink}</div>
            </>
          )}
        </form>
      )}
    </Modal>
  );
};
