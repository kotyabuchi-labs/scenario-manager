'use client';

import { useEffect, useRef } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { TemplateForm } from './TemplateForm';

import { channelTemplateSchema } from '@/lib/channelTemplates/schema';

import type { ChannelTemplate } from '@/lib/channelTemplates/schema';
import type { SavedChannelTemplate, TemplateSource } from '../interface';

type TemplateEditorProps = {
  /** 保存済みのテンプレートか、新しく作るときの元 */
  editing: SavedChannelTemplate | TemplateSource;
  initialValues: ChannelTemplate;
  /** 削除すると「標準」に変わるセッションの数。取得できなければ null */
  sessionCount: number | null;
  /** 開いたときに見出しへフォーカスを移すか。取り込んだ直後は、押したボタンが無くなっているため */
  isTitleFocused: boolean;
  onCreated: (templateId: string) => void;
  onDeleted: () => void;
};

/** 1件のテンプレートの編集。同じ入力値を、並び・見本・設定の欄で使う。 */
export const TemplateEditor = ({
  editing,
  initialValues: { name, channels },
  sessionCount,
  isTitleFocused,
  onCreated,
  onDeleted,
}: TemplateEditorProps) => {
  const form = useForm<ChannelTemplate>({
    resolver: zodResolver(channelTemplateSchema),
    defaultValues: { name, channels },
  });

  // 保存や削除を待つ間に別の画面へ移っていたら、終わっても引き戻さない
  const isShown = useRef(true);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  return (
    <FormProvider {...form}>
      <TemplateForm
        editing={editing}
        sessionCount={sessionCount}
        isTitleFocused={isTitleFocused}
        onCreated={(templateId) => {
          if (isShown.current) onCreated(templateId);
        }}
        onDeleted={() => {
          if (isShown.current) onDeleted();
        }}
      />
    </FormProvider>
  );
};

export type { TemplateEditorProps };
