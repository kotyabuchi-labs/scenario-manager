import { isNil } from 'ramda';

import { countTemplateSessions, getOwnChannelTemplates } from './adapter';
import { readSharedTemplate } from './sharedTemplate';

import {
  BLANK_CHANNELS,
  CHANNEL_TEMPLATE_PRESETS,
} from '@/lib/channelTemplates/presets';
import { getCurrentUserId } from '@/lib/currentUser';

import type { ChannelTemplate } from '@/lib/channelTemplates/schema';
import type {
  OpenedShareLink,
  SavedChannelTemplate,
  TemplateSelection,
  TemplateSource,
} from './interface';
import type { ChannelTemplatesSearchParams } from './searchParams';

const COPY_SUFFIX = 'のコピー';

const createDraft = (source: TemplateSource): ChannelTemplate => {
  if (source === 'blank') {
    return { name: '', channels: BLANK_CHANNELS };
  }
  const { name, channels } = CHANNEL_TEMPLATE_PRESETS[source];
  return { name: `${name}${COPY_SUFFIX}`, channels };
};

const selectTemplate = (
  templates: SavedChannelTemplate[],
  sessionCounts: Map<string, number> | null,
  { template: templateId, from }: ChannelTemplatesSearchParams,
): TemplateSelection => {
  if (!isNil(templateId)) {
    const template = templates.find((item) => item.templateId === templateId);
    return isNil(template)
      ? { status: 'not-found' }
      : {
          status: 'saved',
          template,
          sessionCount: isNil(sessionCounts)
            ? null
            : (sessionCounts.get(templateId) ?? 0),
        };
  }
  if (isNil(from)) return { status: 'none' };
  return { status: 'new', source: from, draft: createDraft(from) };
};

const openShareLink = async (
  input: string | null,
): Promise<OpenedShareLink | null> =>
  isNil(input) ? null : { input, result: await readSharedTemplate(input) };

/**
 * チャンネル構成の画面に出す、自分のテンプレートの一覧と、編集の欄に出すもの。
 * 他人のテンプレートを指していても、消えたものと同じ `not-found` を返す
 */
export const getChannelTemplatesViewModel = async (
  params: ChannelTemplatesSearchParams,
) => {
  const user = await getCurrentUserId();
  if (!user.success) {
    if (user.error.reason === 'unauthenticated') {
      return { status: 'guest' } as const;
    }
    if (user.error.reason === 'unregistered') {
      return { status: 'unregistered' } as const;
    }
    throw new Error(user.error.message);
  }

  const [templates, sessionCounts, shareLink] = await Promise.all([
    getOwnChannelTemplates(user.data),
    countTemplateSessions(),
    openShareLink(params.share),
  ]);
  if (!templates.success) throw templates.error;

  return {
    status: 'registered',
    templates: templates.data,
    shareLink,
    selection: selectTemplate(
      templates.data,
      sessionCounts.success ? sessionCounts.data : null,
      params,
    ),
  } as const;
};
