import { isNil } from 'ramda';

import { listTemplateChoices } from '@/lib/channelTemplates/templateChoices';

import type { SessionChannelTemplateView } from '../../../interface';

/** 選ばれているか、作成に使ったテンプレートの名前 */
export const templateNameOf = (
  template: SessionChannelTemplateView | undefined,
): string | null => {
  if (isNil(template) || template.status === 'unavailable') return null;
  if (template.status !== 'selectable') return template.templateName;
  const { templateId, ownTemplates, othersTemplate } = template;
  return (
    listTemplateChoices(ownTemplates, othersTemplate).find(
      ({ value }) => value === templateId,
    )?.label ?? null
  );
};
