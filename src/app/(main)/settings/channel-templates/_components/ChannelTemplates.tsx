'use client';

import { useEffect, useRef, useState } from 'react';
import { ListBullets, MagnifyingGlassMinus } from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';

import { savedTemplateHref } from '../searchParams';
import * as styles from './styles';
import { TemplateEditor } from './TemplateEditor';
import { TemplateList } from './TemplateList';
import { useEditorKey } from './useEditorKey';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { EmptyState } from '@/components/blocks/EmptyState';
import { LinkButton } from '@/components/elements/link-button';
import { settings_grid, settings_shell } from '@/styles/settingsPage';

import type {
  OpenedShareLink,
  SavedChannelTemplate,
  TemplateSelection,
} from '../interface';

type ChannelTemplatesProps = {
  templates: SavedChannelTemplate[];
  selection: TemplateSelection;
  shareLink: OpenedShareLink | null;
};

/** 左にテンプレートの一覧、右に選んだテンプレートの編集を出す。狭い幅では片方ずつ出す。 */
export const ChannelTemplates = ({
  templates,
  selection,
  shareLink,
}: ChannelTemplatesProps) => {
  const router = useRouter();
  const { editorKey, keepEditorFor } = useEditorKey(selection);
  const [isDeleted, setIsDeleted] = useState(false);
  const [importedId, setImportedId] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isListOnly = selection.status === 'none';

  useEffect(() => {
    if (!isDeleted || !isListOnly) return;
    headingRef.current?.focus();
    setIsDeleted(false);
  }, [isDeleted, isListOnly]);

  const handleCreated = (templateId: string) => {
    keepEditorFor(templateId);
    router.replace(savedTemplateHref(templateId), {
      scroll: false,
    });
  };

  const handleDeleted = () => {
    setIsDeleted(true);
    router.replace('/settings/channel-templates');
  };

  return (
    <div className={settings_shell}>
      <div className={settings_grid}>
        <div className={styles.pane({ isHiddenWhenNarrow: !isListOnly })}>
          <BrowsePanel layout="list">
            <TemplateList
              templates={templates}
              currentId={
                selection.status === 'saved'
                  ? selection.template.templateId
                  : undefined
              }
              shareLink={shareLink}
              onImported={(templateId) => setImportedId(templateId)}
              headingRef={headingRef}
            />
          </BrowsePanel>
        </div>
        <div className={styles.pane({ isHiddenWhenNarrow: isListOnly })}>
          {isListOnly ? null : (
            <h1 className={styles.narrowHeading}>チャンネル構成</h1>
          )}
          {selection.status === 'saved' || selection.status === 'new' ? (
            <TemplateEditor
              key={editorKey}
              editing={
                selection.status === 'saved'
                  ? selection.template
                  : selection.source
              }
              initialValues={
                selection.status === 'saved'
                  ? selection.template
                  : selection.draft
              }
              sessionCount={
                selection.status === 'saved' ? selection.sessionCount : 0
              }
              isTitleFocused={
                selection.status === 'saved' &&
                selection.template.templateId === importedId
              }
              onCreated={handleCreated}
              onDeleted={handleDeleted}
            />
          ) : (
            <BrowsePanel layout="list">
              {selection.status === 'not-found' ? (
                <EmptyState
                  icon={<MagnifyingGlassMinus />}
                  title="テンプレートが見つかりません"
                  description="削除されたか、URL が違うようです。"
                >
                  <div className={styles.narrowOnly}>
                    <LinkButton
                      href="/settings/channel-templates"
                      size="sm"
                      variant="subtle"
                      status="secondary"
                    >
                      チャンネル構成に戻る
                    </LinkButton>
                  </div>
                </EmptyState>
              ) : (
                <EmptyState
                  icon={<ListBullets />}
                  title="編集するテンプレートを選んでください"
                />
              )}
            </BrowsePanel>
          )}
        </div>
      </div>
    </div>
  );
};

export type { ChannelTemplatesProps };
