import {
  createLoader,
  type inferParserType,
  parseAsString,
  parseAsStringLiteral,
} from 'nuqs/server';

import { channelTemplatePresetIdSchema } from '@/lib/channelTemplates/presets';
import { formatShareId, SHARE_ID_PARAM } from '@/lib/channelTemplates/shareId';

import type { Route } from 'next';
import type { TemplateSource } from './interface';

/** 編集するテンプレート。template は保存済みの ID、from は新しく作るときの元（blank は空から） */
const searchParamsParsers = {
  template: parseAsString,
  from: parseAsStringLiteral([
    'blank',
    ...channelTemplatePresetIdSchema.options,
  ]),
};

export const loadChannelTemplatesSearchParams =
  createLoader(searchParamsParsers);

/** 保存済みのテンプレートを開いた状態の URL。 */
export const savedTemplateHref = (templateId: string) =>
  `/settings/channel-templates?template=${templateId}` as Route;

/** 新しいテンプレートを作る状態の URL。source は元にするもの（blank は空から） */
export const newTemplateHref = (source: TemplateSource) =>
  `/settings/channel-templates?from=${source}` as Route;

/** 共有したテンプレートを取り込む状態の URL */
export const sharedTemplateHref = (shareId: string) =>
  `/settings/channel-templates?${SHARE_ID_PARAM}=${formatShareId(shareId)}` as Route;

export type ChannelTemplatesSearchParams = inferParserType<
  typeof searchParamsParsers
>;
