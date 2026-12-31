'use client';

import { useEffect, useState } from 'react';
import { isNil } from 'ramda';

import type { TemplateSelection } from '../interface';

type CreatedTemplate = {
  templateId: string;
  /** 保存する前から使っている key */
  editorKey: string;
  /** 保存したテンプレートの URL に移ったか */
  hasMoved: boolean;
};

/**
 * 編集の欄の key。選ぶものが変わったら作り直す。
 * 新しく作ったものを保存したときだけは、URL が変わっても作り直さず、保存の知らせと選んだチャンネルを残す
 */
export const useEditorKey = (selection: TemplateSelection) => {
  const [created, setCreated] = useState<CreatedTemplate | null>(null);
  const savedId =
    selection.status === 'saved' ? selection.template.templateId : undefined;

  useEffect(() => {
    if (isNil(savedId)) return;
    setCreated((current) =>
      current?.templateId === savedId && !current.hasMoved
        ? { ...current, hasMoved: true }
        : current,
    );
  }, [savedId]);

  const getEditorKey = () => {
    if (selection.status === 'new') {
      if (isNil(created)) return selection.source;
      // 保存してから URL が変わるまでは、保存した編集の欄のままにする
      return created.hasMoved
        ? `${selection.source}:${created.templateId}`
        : created.editorKey;
    }
    if (isNil(savedId)) return '';
    return savedId === created?.templateId ? created.editorKey : savedId;
  };
  const editorKey = getEditorKey();

  const keepEditorFor = (templateId: string) =>
    setCreated({ templateId, editorKey, hasMoved: false });

  return { editorKey, keepEditorFor };
};
