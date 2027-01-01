'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { ArrowLeft, ShareNetwork, Trash } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { ChannelList } from './ChannelList';
import { ChannelPreview } from './ChannelPreview';
import { ChannelSettings } from './ChannelSettings';
import { ChannelSettingsPanel } from './ChannelSettingsPanel';
import { DeleteTemplateDialog } from './DeleteTemplateDialog';
import { ShareTemplateDialog } from './ShareTemplateDialog';
import * as styles from './styles';
import { findTemplateIssues } from './templateIssues';
import { findSaveBlocker, getTemplateStatus } from './templateStatus';
import { useSaveTemplate } from './useSaveTemplate';
import { useShareId } from './useShareId';
import { useTemplateChannels } from './useTemplateChannels';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { FormFooter } from '@/components/blocks/FormFooter';
import { LeaveGuard } from '@/components/blocks/LeaveGuard';
import { useTwoPaneWidth } from '@/components/blocks/TwoPaneLayout';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { Modal } from '@/components/elements/modal';
import { settings_editor } from '@/styles/settingsPage';

import type { ComponentProps } from 'react';
import type {
  ChannelTemplate,
  TemplateChannel,
} from '@/lib/channelTemplates/schema';
import type { SavedChannelTemplate, TemplateSource } from '../interface';

type TemplateFormProps = {
  editing: SavedChannelTemplate | TemplateSource;
  /** 削除すると「標準」に変わるセッションの数。取得できなければ null */
  sessionCount: number | null;
  /** 開いたときに見出しへフォーカスを移すか。取り込んだ直後は、押したボタンが無くなっているため */
  isTitleFocused: boolean;
  onCreated: (templateId: string) => void;
  onDeleted: () => void;
};

/** テンプレートの名前・並び・見本と、保存の段。チャンネルの設定は、並びに重ねて開く（狭い幅ではシート）。 */
export const TemplateForm = ({
  editing,
  sessionCount,
  isTitleFocused,
  onCreated,
  onDeleted,
}: TemplateFormProps) => {
  const id = useId();
  const formId = `${id}-form`;
  const nameId = `${id}-name`;
  const nameErrorId = `${id}-name-error`;
  const {
    control,
    handleSubmit,
    register,
    reset,
    formState: { defaultValues, dirtyFields, isDirty, submitCount },
  } = useFormContext<ChannelTemplate>();
  const name = useWatch({ control, name: 'name' });
  const {
    ids,
    channels,
    selectedIndex,
    announcement,
    selectChannel,
    addChannel,
    removeChannel,
    moveChannel,
    changeChannel,
  } = useTemplateChannels();
  const {
    isSaved,
    templateId,
    isPending,
    feedback,
    clearFeedback,
    save,
    loadLatest,
  } = useSaveTemplate(editing, (createdId) => onCreated(createdId));

  const editorRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const selectedRowRef = useRef<HTMLButtonElement>(null);
  // 測り終わるまでは広い幅として扱う。設定は押してから開くので、測る前に出ることはない
  const isWide =
    useTwoPaneWidth(editorRef, styles.SETTINGS_PANEL_MIN_WIDTH) !== false;
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const { shareId, setShareId } = useShareId(
    typeof editing === 'string' ? null : editing.shareId,
  );

  useEffect(() => {
    if (isTitleFocused) titleRef.current?.focus();
  }, [isTitleFocused]);

  const issues = findTemplateIssues({ name, channels });
  const isNameTouched = dirtyFields.name === true || submitCount > 0;
  const nameError = isNameTouched ? issues.name : undefined;
  const isResetBlocked = !isDirty || isPending;
  const isSaveBlocked =
    (isSaved && !isDirty) ||
    isPending ||
    !isNil(findSaveBlocker({ issues, isNameTouched }));

  const handleSave: NonNullable<ComponentProps<'form'>['onSubmit']> = (
    event,
  ) => {
    if (isSaveBlocked) {
      event.preventDefault();
      return;
    }
    void handleSubmit((values) => save(values))(event);
  };

  const handleReset = () => {
    reset();
    clearFeedback();
  };

  const handleLoadLatest = () => {
    loadLatest();
    // 押したボタンは消えるので、見出しにフォーカスを移す
    titleRef.current?.focus();
  };

  const handleSelect = (index: number) => {
    selectChannel(index);
    setIsSettingsOpen(true);
  };

  const handleAdd = (kind: TemplateChannel['kind']) => {
    addChannel(kind);
    setIsSettingsOpen(true);
  };

  const channel = channels[selectedIndex];
  const settings = isNil(channel) ? null : (
    <ChannelSettings
      layout={isWide ? 'panel' : 'sheet'}
      channel={channel}
      issues={issues.channels[selectedIndex] ?? {}}
      index={selectedIndex}
      count={channels.length}
      onChange={(patch) => changeChannel(patch)}
      onMove={(from, to) => moveChannel(from, to)}
    />
  );
  const status = getTemplateStatus({
    issues,
    isNameTouched,
    isDirty,
    isPending,
    isSaved,
    feedback,
  });
  const settingsTitle = `「${channel?.name ?? ''}」の設定`;

  return (
    <div ref={editorRef} className={`${settings_editor} ${styles.editorPane}`}>
      <BrowsePanel
        layout="list"
        overlay={
          <FormFooter
            formId={formId}
            status={status}
            saveLabel="保存する"
            isSaveBlocked={isSaveBlocked}
            isResetBlocked={isResetBlocked}
            onReset={handleReset}
            statusAction={
              feedback?.status === 'conflict' ? (
                <Button
                  type="button"
                  size="sm"
                  variant="subtle"
                  status="secondary"
                  onClick={handleLoadLatest}
                >
                  最新の内容を読み込む
                </Button>
              ) : null
            }
          />
        }
      >
        <form
          id={formId}
          noValidate
          className={styles.form}
          aria-labelledby={`${id}-title`}
          onSubmit={handleSave}
        >
          <div className={styles.editor_header}>
            <Link
              href="/settings/channel-templates"
              className={styles.editor_backLink}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              チャンネル構成
            </Link>
            <div className={styles.editor_titleRow}>
              <h2
                ref={titleRef}
                id={`${id}-title`}
                tabIndex={-1}
                className={styles.editor_title}
              >
                {isSaved ? 'テンプレートを編集' : '新しいテンプレート'}
              </h2>
              {isNil(shareId) ? null : (
                <Badge
                  size="sm"
                  variant="success"
                  className={styles.editor_sharedBadge}
                >
                  共有中
                </Badge>
              )}
            </div>
            <div className={styles.editor_name}>
              <FormField
                id={nameId}
                label="テンプレートの名前"
                required
                error={nameError ? { message: nameError } : undefined}
                errorId={nameErrorId}
              >
                <Input
                  id={nameId}
                  required
                  aria-invalid={!isNil(nameError)}
                  aria-describedby={nameError ? nameErrorId : undefined}
                  size="form"
                  focusStyle="field"
                  {...register('name')}
                />
              </FormField>
            </div>
            {isSaved ? (
              <div className={styles.editor_actions}>
                <Button
                  type="button"
                  size="md"
                  variant="subtle"
                  status="secondary"
                  prefix={<ShareNetwork aria-hidden="true" />}
                  onClick={() => setIsShareOpen(true)}
                >
                  共有
                </Button>
                <Button
                  type="button"
                  size="md"
                  variant="subtle"
                  status="secondary"
                  prefix={<Trash aria-hidden="true" />}
                  aria-label="このテンプレートを削除"
                  onClick={() => setIsDeleteOpen(true)}
                >
                  <span>
                    <span className={styles.wideOnly}>このテンプレートを</span>
                    削除
                  </span>
                </Button>
              </div>
            ) : null}
          </div>
          <div className={styles.channelsAndPreview}>
            <ChannelList
              ids={ids}
              channels={channels}
              selectedIndex={selectedIndex}
              announcement={announcement}
              issues={issues}
              isSettingsOpen={isSettingsOpen}
              listRef={listRef}
              selectedRef={selectedRowRef}
              onSelect={handleSelect}
              addChannel={handleAdd}
              removeChannel={(index) => removeChannel(index)}
              moveChannel={(from, to) => moveChannel(from, to)}
            />
            <hr className={`${styles.divider} ${styles.wideOnly}`} />
            <ChannelPreview channels={channels} />
          </div>
        </form>
      </BrowsePanel>
      <ChannelSettingsPanel
        open={isSettingsOpen && isWide}
        onOpenChange={({ open }) => setIsSettingsOpen(open)}
        title={settingsTitle}
        listRef={listRef}
        returnFocusRef={selectedRowRef}
      >
        {settings}
      </ChannelSettingsPanel>
      <Modal
        open={isSettingsOpen && !isWide}
        onOpenChange={({ open }) => setIsSettingsOpen(open)}
        title={settingsTitle}
        mobileSheet
        closeOnInteractOutside
        initialFocus="close"
      >
        {settings}
        {/* シートの後ろは読み上げの対象から外れるので、並びと状態の知らせをここにも置く */}
        <output className={styles.srOnly}>{announcement}</output>
        <output className={styles.srOnly}>{status?.message}</output>
      </Modal>
      <ShareTemplateDialog
        templateId={templateId}
        shareId={shareId}
        hasUnsavedChanges={isDirty}
        open={isShareOpen}
        onOpenChange={({ open }) => setIsShareOpen(open)}
        onShareIdChange={(nextShareId) => setShareId(nextShareId)}
      />
      <DeleteTemplateDialog
        templateId={templateId}
        name={defaultValues?.name ?? name}
        sessionCount={sessionCount}
        open={isDeleteOpen}
        onOpenChange={({ open }) => setIsDeleteOpen(open)}
        onDeleted={onDeleted}
      />
      <LeaveGuard isDirty={isDirty} />
    </div>
  );
};

export type { TemplateFormProps };
