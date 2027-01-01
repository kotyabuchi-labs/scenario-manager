'use client';

import { useState } from 'react';

import { sharedTemplateHref } from '../searchParams';
import { CopyField } from './CopyField';

import { useCopyToClipboard } from '@/hooks/useCopyToClipboard';
import { formatShareId } from '@/lib/channelTemplates/shareId';

type ShareFieldsProps = {
  shareId: string;
};

/** 共有中のテンプレートを渡すためのリンクと ID。コピーの結果は、最後に押した方だけに出す。 */
export const ShareFields = ({ shareId }: ShareFieldsProps) => {
  const { copyResult, copy } = useCopyToClipboard();
  const [lastPressed, setLastPressed] = useState<'link' | 'id' | null>(null);

  return (
    <>
      <CopyField
        label="リンク"
        value={`${location.origin}${sharedTemplateHref(shareId)}`}
        copyResult={lastPressed === 'link' ? copyResult : null}
        onCopy={(value) => {
          setLastPressed('link');
          void copy(value);
        }}
      />
      <CopyField
        label="ID"
        value={formatShareId(shareId)}
        copyResult={lastPressed === 'id' ? copyResult : null}
        onCopy={(value) => {
          setLastPressed('id');
          void copy(value);
        }}
      />
    </>
  );
};

export type { ShareFieldsProps };
