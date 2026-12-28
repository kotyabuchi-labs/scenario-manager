'use client';

import { useId, useRef, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { ArrowLeft, Trash } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { ProfileFormFooter } from '../../_components/ProfileFormFooter';
import { editor } from '../../_components/styles';
import { ChannelList } from './ChannelList';
import { ChannelPreview } from './ChannelPreview';
import { ChannelSettings } from './ChannelSettings';
import { DeleteTemplateDialog } from './DeleteTemplateDialog';
import * as styles from './styles';
import { findTemplateIssues } from './templateIssues';
import { findSaveBlocker, getTemplateStatus } from './templateStatus';
import { useSaveTemplate } from './useSaveTemplate';
import { useTemplateChannels } from './useTemplateChannels';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { LeaveGuard } from '@/components/blocks/LeaveGuard';
import { useTwoPaneWidth } from '@/components/blocks/TwoPaneLayout';
import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { Modal } from '@/components/elements/modal';

import type { ComponentProps } from 'react';
import type {
  ChannelTemplate,
  TemplateChannel,
} from '@/lib/channelTemplates/schema';
import type { SavedChannelTemplate, TemplateSource } from '../interface';

type TemplateFormProps = {
  editing: SavedChannelTemplate | TemplateSource;
  onCreated: (templateId: string) => void;
  onDeleted: () => void;
};

/** テンプレートの名前・並び・見本・設定の欄と、保存の段。狭い幅では設定をシートで開く。 */
export const TemplateForm = ({
  editing,
  onCreated,
  onDeleted,
}: TemplateFormProps) => {
  const id = useId();
  const formId = `${id}-form`;
  const nameId = `${id}-name`;
  const nameErrorId = `${id}-name-error`;
  const settingsTitleId = `${id}-settings`;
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
  const isWide = useTwoPaneWidth(editorRef, styles.SIDE_BY_SIDE_MIN_WIDTH);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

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
    setIsSheetOpen(isWide === false);
  };

  const handleAdd = (kind: TemplateChannel['kind']) => {
    addChannel(kind);
    setIsSheetOpen(isWide === false);
  };

  const channel = channels[selectedIndex];
  const settings = isNil(channel) ? null : (
    <ChannelSettings
      layout={isWide === false ? 'sheet' : 'column'}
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
    <div ref={editorRef} className={editor}>
      <BrowsePanel
        layout="list"
        overlay={
          <ProfileFormFooter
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
              href="/profile/channel-templates"
              className={styles.editor_backLink}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              チャンネル構成
            </Link>
            <h2
              ref={titleRef}
              id={`${id}-title`}
              tabIndex={-1}
              className={styles.editor_title}
            >
              {isSaved ? 'テンプレートを編集' : '新しいテンプレート'}
            </h2>
            <div className={styles.editor_name}>
              <FormField
                id={nameId}
                label="テンプレートの名前"
                required
                requiredText="必須"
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
              <Button
                type="button"
                size="md"
                className={styles.editor_delete}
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
            ) : null}
          </div>
          <div className={styles.columns}>
            <div className={styles.columns_main}>
              <ChannelList
                ids={ids}
                channels={channels}
                selectedIndex={selectedIndex}
                announcement={announcement}
                issues={issues}
                onSelect={handleSelect}
                addChannel={handleAdd}
                removeChannel={(index) => removeChannel(index)}
                moveChannel={(from, to) => moveChannel(from, to)}
              />
              <hr className={`${styles.divider} ${styles.wideOnly}`} />
              <ChannelPreview channels={channels} />
            </div>
            {/* 測る前と、シートで開いている間に並べて出さないよう、狭い幅では CSS でも隠す */}
            {isWide === false ? null : (
              <section
                className={styles.columns_settings}
                aria-labelledby={settingsTitleId}
              >
                <h3
                  id={settingsTitleId}
                  className={styles.section_title}
                  data-user-value
                >
                  {settingsTitle}
                </h3>
                {settings}
              </section>
            )}
          </div>
        </form>
      </BrowsePanel>
      <Modal
        open={isSheetOpen && isWide === false}
        onOpenChange={({ open }) => setIsSheetOpen(open)}
        title={settingsTitle}
        mobileSheet
        closeOnInteractOutside
        initialFocus="close"
      >
        {settings}
        {/* シートの後ろは読み上げの対象から外れるので、並びと状態の知らせをここにも置く */}
        <output className={styles.srOnly}>{announcement}</output>
        <output className={styles.srOnly}>{status.message}</output>
      </Modal>
      <DeleteTemplateDialog
        templateId={templateId}
        name={defaultValues?.name ?? name}
        open={isDeleteOpen}
        onOpenChange={({ open }) => setIsDeleteOpen(open)}
        onDeleted={onDeleted}
      />
      <LeaveGuard isDirty={isDirty} />
    </div>
  );
};

export type { TemplateFormProps };
