import { isNil } from 'ramda';

import { getSharedChannelTemplate } from './adapter';
import {
  SHARED_TEMPLATE_NOT_FOUND_MESSAGE,
  SHARED_TEMPLATE_READ_FAILED_MESSAGE,
} from './messages';

import { parseShareId } from '@/lib/channelTemplates/shareId';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { SharedChannelTemplate } from './interface';

/** ID か共有リンクから、共有中のテンプレートを読む。形の違う ID も、共有を止めた ID も同じ失敗にする */
export const readSharedTemplate = async (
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
