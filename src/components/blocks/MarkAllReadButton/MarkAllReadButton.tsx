import { Checks } from '@phosphor-icons/react/ssr';

import { Button } from '@/components/elements/button/button';

type MarkAllReadButtonProps = {
  /** 未読があるか。無ければ押せない状態で出す */
  hasUnread: boolean;
  onClick: () => void;
};

/** 通知の「すべて既読にする」ボタン。ベルのパネルと通知の画面で同じものを使う。 */
export const MarkAllReadButton = ({
  hasUnread,
  onClick,
}: MarkAllReadButtonProps) => (
  <Button
    type="button"
    variant="ghost"
    status="secondary"
    size="sm"
    // disabled にすると押した直後にフォーカスが外れるので、aria-disabled で押せない状態を伝える。
    // 未読が無いときに押されても、呼び出し側は既読にするものが無いので何もしない
    aria-disabled={!hasUnread}
    onClick={onClick}
  >
    <Checks size={16} aria-hidden="true" />
    すべて既読にする
  </Button>
);

export type { MarkAllReadButtonProps };
