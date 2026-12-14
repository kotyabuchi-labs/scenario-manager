'use client';

import { Plus } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { Button } from '@/components/elements/button/button';

type SessionSubmitBarProps = {
  isSubmitting: boolean;
};

export const SessionSubmitBar = ({ isSubmitting }: SessionSubmitBarProps) => {
  return (
    <div className={creationLayout.creationSubmitBar}>
      <Button asChild size="md" variant="ghost" status="secondary">
        <Link href="/sessions">キャンセル</Link>
      </Button>
      <Button
        type="submit"
        size="md"
        status="primary"
        disabled={isSubmitting}
        loading={isSubmitting}
        loadingText="作成中..."
        prefix={<Plus size={18} aria-hidden="true" />}
      >
        セッションを作成
      </Button>
    </div>
  );
};
