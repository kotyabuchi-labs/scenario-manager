import { ArrowLeft, CaretRight, Plus } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { TEMPLATE_LIMIT_MESSAGE } from '../messages';
import { newTemplateHref, savedTemplateHref } from '../searchParams';
import { ImportTemplate } from './ImportTemplate';
import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { LinkButton } from '@/components/elements/link-button';
import {
  CHANNEL_TEMPLATE_PRESETS,
  channelTemplatePresetIdSchema,
} from '@/lib/channelTemplates/presets';
import { MAX_TEMPLATES_PER_USER } from '@/lib/channelTemplates/schema';
import { summarizeTemplate } from '@/lib/channelTemplates/templateChoices';

import type { Ref } from 'react';
import type { OpenedShareLink, SavedChannelTemplate } from '../interface';

type TemplateListProps = {
  templates: SavedChannelTemplate[];
  /** 編集の欄に出しているテンプレート */
  currentId: string | undefined;
  shareLink: OpenedShareLink | null;
  onImported: (templateId: string) => void;
  headingRef?: Ref<HTMLHeadingElement>;
};

/** 自分のテンプレートと既定のテンプレートの一覧。選ぶ・複製する・新しく作る入口を持つ。 */
export const TemplateList = ({
  templates,
  currentId,
  shareLink,
  onImported,
  headingRef,
}: TemplateListProps) => {
  const isLimitReached = templates.length >= MAX_TEMPLATES_PER_USER;

  return (
    <div className={styles.list}>
      <Link href="/settings" className={styles.backLink}>
        <ArrowLeft size={16} aria-hidden="true" />
        アプリ設定に戻る
      </Link>
      <div className={styles.list_header}>
        <h1 ref={headingRef} tabIndex={-1} className={styles.list_title}>
          チャンネル構成
        </h1>
        <Badge size="sm" variant="muted">
          {templates.length}
          <span className={styles.srOnly}>件</span>
        </Badge>
      </div>

      <h2 id="own-templates" className={styles.list_groupTitle}>
        自分のテンプレート
      </h2>
      {templates.length > 0 ? (
        <nav aria-labelledby="own-templates">
          <ul className={styles.list_items}>
            {templates.map((template) => (
              <li key={template.templateId}>
                <Link
                  href={savedTemplateHref(template.templateId)}
                  className={styles.list_item}
                  aria-current={
                    template.templateId === currentId ? 'page' : undefined
                  }
                >
                  <span className={styles.list_itemText}>
                    <span className={styles.list_itemName}>
                      {template.name}
                    </span>
                    <span className={styles.hint}>
                      {summarizeTemplate(template)}
                    </span>
                  </span>
                  {isNil(template.shareId) ? null : (
                    <Badge size="xs" variant="success">
                      共有中
                    </Badge>
                  )}
                  <span className={styles.list_itemArrow}>
                    <CaretRight size={16} aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : (
        <p className={styles.list_empty}>自分のテンプレートはまだありません</p>
      )}

      <div className={styles.list_new}>
        {isLimitReached ? (
          <p className={styles.list_limit}>{TEMPLATE_LIMIT_MESSAGE}</p>
        ) : (
          <LinkButton
            href={newTemplateHref('blank')}
            className={styles.touchButton}
            size="sm"
            variant="subtle"
            status="secondary"
          >
            <Plus aria-hidden="true" />
            新しいテンプレートを作る
          </LinkButton>
        )}
        <ImportTemplate
          key={shareLink?.input}
          shareLink={shareLink}
          isLimitReached={isLimitReached}
          onImported={onImported}
        />
      </div>

      <h2 id="preset-templates" className={styles.list_groupTitle}>
        既定のテンプレート
      </h2>
      <ul className={styles.list_items} aria-labelledby="preset-templates">
        {channelTemplatePresetIdSchema.options.map((presetId) => {
          const { name, summary } = CHANNEL_TEMPLATE_PRESETS[presetId];
          return (
            <li key={presetId} className={styles.list_preset}>
              <span className={styles.list_itemText}>
                <span className={styles.list_itemName}>{name}</span>
                <span className={styles.hint}>{summary}</span>
              </span>
              {isLimitReached ? null : (
                <LinkButton
                  href={newTemplateHref(presetId)}
                  size="xs"
                  className={styles.touchButton}
                  variant="subtle"
                  status="secondary"
                  aria-label={`${name}を複製`}
                >
                  複製
                </LinkButton>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export type { TemplateListProps };
