import { useId } from 'react';

import * as pageStyles from '../../styles';
import { ManagerOnlyBadge } from '../ManagerOnlyBadge';
import { ChannelTemplateCard } from './ChannelTemplateCard';
import { ChannelTemplatePicker } from './ChannelTemplatePicker';

import { SectionLoadError } from '@/components/blocks/SectionLoadError';
import { Badge } from '@/components/elements/badge';

import type { SessionChannelTemplateView } from '../../../interface';

type ChannelTemplateSectionProps = {
  sessionId: string;
  template: SessionChannelTemplateView;
};

/** `/channels` で作るチャンネルの構成（主催者向け） */
export const ChannelTemplateSection = ({
  sessionId,
  template,
}: ChannelTemplateSectionProps) => {
  const titleId = useId();
  return (
    <section className={pageStyles.detailSection} aria-labelledby={titleId}>
      <div className={pageStyles.sectionHeadingRow}>
        <h2 id={titleId} className={pageStyles.sectionTitle}>
          Discordのチャンネル
        </h2>
        <ManagerOnlyBadge />
      </div>
      {template.status === 'unavailable' && (
        <SectionLoadError subject="チャンネル構成" />
      )}
      {template.status === 'created' && (
        <ChannelTemplateCard summary={template.templateName}>
          <Badge size="xs" variant="muted">
            作成済み
          </Badge>
        </ChannelTemplateCard>
      )}
      {template.status === 'selectable' && (
        <ChannelTemplatePicker
          sessionId={sessionId}
          templateId={template.templateId}
          ownTemplates={template.ownTemplates}
          othersTemplate={template.othersTemplate}
        />
      )}
    </section>
  );
};
