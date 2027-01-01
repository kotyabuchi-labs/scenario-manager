'use client';

import { useRef, useState, useTransition } from 'react';
import { useFormContext } from 'react-hook-form';
import { useRouter } from 'next/navigation';
import { equals, isNil } from 'ramda';
import { ulid } from 'ulid';
import { z } from 'zod';

import { saveChannelTemplateAction } from '../actions';
import { TEMPLATE_SAVE_FAILED_MESSAGE } from '../messages';
import { describeFailure } from './describeFailure';

import { useFormDraft } from '@/hooks/useFormDraft';
import { channelTemplateSchema } from '@/lib/channelTemplates/schema';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';
import { sendNewRow } from '@/lib/sendNewRow';

import type { ChannelTemplate } from '@/lib/channelTemplates/schema';
import type { SavedChannelTemplate, TemplateSource } from '../interface';
import type { TemplateTarget } from '../schema';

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
  /** 送ったのに結果が分からなかった内容。保存できていたら、次の保存はその続きとして扱う */
  const unconfirmed = useRef<ChannelTemplate[]>([]);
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
      const send = (sent: TemplateTarget) =>
        confirmRepeatableSave(() => saveChannelTemplateAction(sent, values));
      const { id: templateId, result } = await sendNewRow(
        target.templateId,
        async (id) => {
          const answer = await send({ ...target, templateId: id });
          const latest =
            isNil(answer) || answer.success ? null : answer.error.latest;
          const isOwnSave =
            !isNil(latest) &&
            unconfirmed.current.some((sent) =>
              equals(sent, { name: latest.name, channels: latest.channels }),
            );
          return isOwnSave
            ? send({ templateId: id, updatedAt: latest.updatedAt })
            : answer;
        },
      );
      setTarget((current) => ({ ...current, templateId }));
      if (isNil(result)) {
        unconfirmed.current.push(values);
        setFeedback({
          status: 'failed',
          message: unconfirmedMessage('テンプレートを保存できた'),
        });
      } else if (result.success) {
        removeDraft();
        unconfirmed.current = [];
        // 保存を待つ間に続けて直した内容は、未保存の変更として残す。変更の有無は、2回目の reset が比べ直す
        reset(values, { keepValues: true });
        reset((current) => current, { keepDefaultValues: true });
        setTarget({ templateId, updatedAt: result.data.updatedAt });
        setFeedback({ status: 'saved' });
        if (isNil(target.updatedAt)) onCreated(templateId);
      } else if (isLoginExpired(result.error)) {
        keepDraftForLogin(TEMPLATE_SAVE_FAILED_MESSAGE, {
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
          message: describeFailure(TEMPLATE_SAVE_FAILED_MESSAGE, result.error),
        });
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
