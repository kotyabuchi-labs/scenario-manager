'use server';

import { revalidatePath } from 'next/cache';
import { equals, isNil } from 'ramda';

import {
  deleteChannelTemplate,
  getOwnChannelTemplate,
  insertChannelTemplate,
  updateChannelTemplate,
} from './adapter';
import {
  TEMPLATE_CONFLICT_MESSAGE,
  TEMPLATE_DELETE_FAILED_MESSAGE,
  TEMPLATE_SAVE_FAILED_MESSAGE,
} from './messages';
import { templateTargetSchema } from './schema';

import { toActionFailure } from '@/lib/actionFailure';
import { channelTemplateSchema } from '@/lib/channelTemplates/schema';
import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok, type Result } from '@/types/result';

import type { ChannelTemplate } from '@/lib/channelTemplates/schema';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { SavedChannelTemplate } from './interface';
import type { TemplateTarget } from './schema';

const TEMPLATES_PATH = '/settings/channel-templates';

type SaveTemplateFailure = SaveFailure & {
  /** 別の画面で先に変わっていたときの、いまの内容。消えていれば null */
  latest?: SavedChannelTemplate | null;
};

/**
 * ログイン中の本人のテンプレートを保存し、保存した版を返す。
 * 応答が届かずにもう一度送ったときは、同じ内容が保存されていれば成功にする
 */
export const saveChannelTemplateAction = async (
  target: TemplateTarget,
  input: ChannelTemplate,
): Promise<Result<{ updatedAt: string }, SaveTemplateFailure>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;

  const parsedTarget = templateTargetSchema.safeParse(target);
  const parsed = channelTemplateSchema.safeParse(input);
  if (!parsedTarget.success || !parsed.success) {
    return err({
      message: parsed.error?.issues[0]?.message ?? TEMPLATE_SAVE_FAILED_MESSAGE,
    });
  }

  const { templateId, updatedAt } = parsedTarget.data;
  const template = parsed.data;
  const saved = isNil(updatedAt)
    ? await insertChannelTemplate(user.data, templateId, template)
    : await updateChannelTemplate(
        user.data,
        { templateId, updatedAt },
        template,
      );
  if (!saved.success) {
    return err(toActionFailure(saved.error, TEMPLATE_SAVE_FAILED_MESSAGE));
  }
  if (!isNil(saved.data)) {
    revalidatePath(TEMPLATES_PATH);
    return ok({ updatedAt: saved.data });
  }

  const latest = await getOwnChannelTemplate(user.data, templateId);
  if (!latest.success) return err({ message: TEMPLATE_SAVE_FAILED_MESSAGE });
  if (
    !isNil(latest.data) &&
    equals({ name: latest.data.name, channels: latest.data.channels }, template)
  ) {
    revalidatePath(TEMPLATES_PATH);
    return ok({ updatedAt: latest.data.updatedAt });
  }
  return err({ message: TEMPLATE_CONFLICT_MESSAGE, latest: latest.data });
};

/** ログイン中の本人のテンプレートを消す。作成済みのチャンネルは変わらない */
export const deleteChannelTemplateAction = async (
  templateId: string,
): Promise<Result<void, SaveFailure>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;

  const deleted = await deleteChannelTemplate(user.data, templateId);
  if (!deleted.success) {
    return err({ message: TEMPLATE_DELETE_FAILED_MESSAGE });
  }

  revalidatePath(TEMPLATES_PATH);
  return ok(undefined);
};
