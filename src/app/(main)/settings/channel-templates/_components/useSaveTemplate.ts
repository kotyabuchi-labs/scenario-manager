'use client';

import { useState, useTransition } from 'react';
import { useFormContext } from 'react-hook-form';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { z } from 'zod';

import { saveChannelTemplateAction } from '../actions';

import { useFormDraft } from '@/hooks/useFormDraft';
import { channelTemplateSchema } from '@/lib/channelTemplates/schema';
import {
  isLoginExpired,
  saveFailureMessage,
  UNKNOWN_SAVE_OUTCOME,
} from '@/lib/saveFailureMessage';

import type { ChannelTemplate } from '@/lib/channelTemplates/schema';
import type { SavedChannelTemplate, TemplateSource } from '../interface';
import type { TemplateTarget } from '../schema';

const SAVE_FAILED_SUMMARY = 'テンプレートを保存できませんでした';

type SaveFeedback =
  | { status: 'saved' }
  | { status: 'failed'; message: string }
  | {
      status: 'conflict';
      message: string;
      latest: SavedChannelTemplate | null;
    };

/** ログインし直すまで残す入力。その間に別の画面で変わったと分かるよう、読み込んだときの版も残す */
const draftSchema = z.object({
  template: channelTemplateSchema,
  updatedAt: z.string().nullable(),
});

const parseDraft = (value: unknown) => draftSchema.safeParse(value).data;

/** テンプレートの保存と、別の画面で先に変わっていたときの読み込み。 */
export const useSaveTemplate = (
  editing: SavedChannelTemplate | TemplateSource,
  onCreated: (templateId: string) => void,
) => {
  const { reset } = useFormContext<ChannelTemplate>();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<SaveFeedback | null>(null);
  const [target, setTarget] = useState<TemplateTarget>(() =>
    typeof editing === 'string'
      ? // 応答が届かずに送り直しても2つできないよう、ID は画面で決める
        { templateId: ulid(), updatedAt: null }
      : { templateId: editing.templateId, updatedAt: editing.updatedAt },
  );
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `channel-template:${typeof editing === 'string' ? editing : editing.templateId}`,
    parse: parseDraft,
    onRestore: ({ template, updatedAt }) => {
      reset(template, { keepDefaultValues: true });
      setTarget((current) => ({ ...current, updatedAt }));
    },
  });

  const save = (values: ChannelTemplate) => {
    // 送る形（前後の空白を除いたもの）に欄を揃え、保存のあとに空白の違いが変更として残らないようにする
    reset(values, { keepDefaultValues: true, keepSubmitCount: true });
    startTransition(async () => {
      setFeedback(null);
      try {
        const result = await saveChannelTemplateAction(target, values);
        if (result.success) {
          removeDraft();
          // 保存を待つ間に続けて直した内容は、未保存の変更として残す。変更の有無は、2回目の reset が比べ直す
          reset(values, { keepValues: true });
          reset((current) => current, { keepDefaultValues: true });
          setTarget({
            templateId: target.templateId,
            updatedAt: result.data.updatedAt,
          });
          setFeedback({ status: 'saved' });
          if (isNil(target.updatedAt)) onCreated(target.templateId);
        } else if (isLoginExpired(result.error)) {
          keepDraftForLogin(SAVE_FAILED_SUMMARY, {
            template: values,
            updatedAt: target.updatedAt,
          });
        } else if (result.error.latest !== undefined) {
          setFeedback({
            status: 'conflict',
            message: result.error.message,
            latest: result.error.latest,
          });
        } else {
          setFeedback({
            status: 'failed',
            message:
              'reason' in result.error
                ? saveFailureMessage(SAVE_FAILED_SUMMARY, result.error)
                : result.error.message,
          });
        }
      } catch {
        setFeedback({ status: 'failed', message: UNKNOWN_SAVE_OUTCOME });
      }
    });
  };

  const loadLatest = () => {
    if (feedback?.status !== 'conflict') return;
    const { latest } = feedback;
    setFeedback(null);
    if (!isNil(latest)) {
      reset({ name: latest.name, channels: latest.channels });
      setTarget({
        templateId: latest.templateId,
        updatedAt: latest.updatedAt,
      });
    }
    // 新しく作ったものが先に保存されていたときは、その URL に移る
    if (!isNil(latest) && isNil(target.updatedAt)) {
      onCreated(latest.templateId);
      return;
    }
    // 一覧も新しくする。消えていたときは、見つからない表示に変わる
    router.refresh();
  };

  return {
    isSaved: !isNil(target.updatedAt),
    templateId: target.templateId,
    isPending,
    feedback,
    clearFeedback: () => setFeedback(null),
    save,
    loadLatest,
  };
};

export type { SaveFeedback };
