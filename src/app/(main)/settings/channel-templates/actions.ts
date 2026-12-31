'use server';

import { revalidatePath } from 'next/cache';
import { equals, isNil } from 'ramda';

import {
  deleteChannelTemplate,
  getOwnChannelTemplate,
  getSharedChannelTemplate,
  insertChannelTemplate,
  shareChannelTemplate,
  unshareChannelTemplate,
  updateChannelTemplate,
} from './adapter';
import {
  SHARED_TEMPLATE_NOT_FOUND_MESSAGE,
  SHARED_TEMPLATE_READ_FAILED_MESSAGE,
  TEMPLATE_CONFLICT_MESSAGE,
  TEMPLATE_DELETE_FAILED_MESSAGE,
  TEMPLATE_IMPORT_FAILED_MESSAGE,
  TEMPLATE_SAVE_FAILED_MESSAGE,
  TEMPLATE_SHARE_FAILED_MESSAGE,
  TEMPLATE_UNSHARE_FAILED_MESSAGE,
} from './messages';
import { templateTargetSchema } from './schema';

import { toActionFailure } from '@/lib/actionFailure';
import { channelTemplateSchema } from '@/lib/channelTemplates/schema';
import { parseShareId } from '@/lib/channelTemplates/shareId';
import { getCurrentUserId } from '@/lib/currentUser';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

import type { ChannelTemplate } from '@/lib/channelTemplates/schema';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { SavedChannelTemplate, SharedChannelTemplate } from './interface';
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

/** ログイン中の本人のテンプレートの共有を始めるか止め、共有中の ID を返す。止めたら null を返す */
export const setTemplateSharedAction = async (
  templateId: string,
  isShared: boolean,
): Promise<Result<{ shareId: string | null }, SaveFailure>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;

  const changed = isShared
    ? await shareChannelTemplate(templateId)
    : await unshareChannelTemplate(user.data, templateId);
  if (!changed.success) {
    return err({
      message: isShared
        ? TEMPLATE_SHARE_FAILED_MESSAGE
        : TEMPLATE_UNSHARE_FAILED_MESSAGE,
    });
  }

  revalidatePath(TEMPLATES_PATH);
  return ok({ shareId: changed.data });
};

const readSharedTemplate = async (
  input: string,
): Promise<Result<SharedChannelTemplate, SaveFailure>> => {
  const shareId = parseShareId(input);
  if (isNil(shareId))
    return err({ message: SHARED_TEMPLATE_NOT_FOUND_MESSAGE });
  const shared = await getSharedChannelTemplate(shareId);
  if (!shared.success) {
    return err({ message: SHARED_TEMPLATE_READ_FAILED_MESSAGE });
  }
  return isNil(shared.data)
    ? err({ message: SHARED_TEMPLATE_NOT_FOUND_MESSAGE })
    : ok(shared.data);
};

/** 入力された ID か共有リンクから、共有中のテンプレートの内容を返す */
export const previewSharedTemplateAction = async (
  input: string,
): Promise<Result<SharedChannelTemplate, SaveFailure>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;

  return readSharedTemplate(input);
};

/**
 * 共有中のテンプレートの写しを、ログイン中の本人のテンプレートとして保存する。
 * templateId は写しの ID。応答が届かずに同じ ID で送り直しても、2つにしない
 */
export const importSharedTemplateAction = async (
  input: string,
  templateId: string,
): Promise<Result<void, SaveFailure>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;
  if (!isValidUlid(templateId)) {
    return err({ message: TEMPLATE_IMPORT_FAILED_MESSAGE });
  }

  const shared = await readSharedTemplate(input);
  if (!shared.success) return shared;
  const { name, channels } = shared.data;
  const inserted = await insertChannelTemplate(user.data, templateId, {
    name,
    channels,
  });
  if (!inserted.success) {
    return err(toActionFailure(inserted.error, TEMPLATE_IMPORT_FAILED_MESSAGE));
  }
  if (isNil(inserted.data)) {
    const sent = await getOwnChannelTemplate(user.data, templateId);
    if (!sent.success || isNil(sent.data)) {
      return err({ message: TEMPLATE_IMPORT_FAILED_MESSAGE });
    }
  }

  revalidatePath(TEMPLATES_PATH);
  return ok(undefined);
};
