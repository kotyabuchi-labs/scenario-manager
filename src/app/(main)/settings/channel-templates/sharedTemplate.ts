import { isNil } from 'ramda';

import { getSharedChannelTemplate } from './adapter';
import {
  SHARED_TEMPLATE_NOT_FOUND_MESSAGE,
  SHARED_TEMPLATE_READ_FAILED_MESSAGE,
} from './messages';

import { parseShareId } from '@/lib/channelTemplates/shareId';
import { err, ok, type Result } from '@/types/result';

import type { SharedChannelTemplate, SharedTemplateFailure } from './interface';

const NOT_FOUND: SharedTemplateFailure = {
  message: SHARED_TEMPLATE_NOT_FOUND_MESSAGE,
  isNotFound: true,
};

/** 共有リンクか ID から、共有中のテンプレートを読む。形の違う ID も、共有を止めた ID も同じ失敗にする */
export const readSharedTemplate = async (
  input: string,
): Promise<Result<SharedChannelTemplate, SharedTemplateFailure>> => {
  const shareId = parseShareId(input);
  if (isNil(shareId)) return err(NOT_FOUND);
  const shared = await getSharedChannelTemplate(shareId);
  if (!shared.success) {
    return err({ message: SHARED_TEMPLATE_READ_FAILED_MESSAGE });
  }
  return isNil(shared.data) ? err(NOT_FOUND) : ok(shared.data);
};
