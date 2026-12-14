'use client';

import { Button } from '@/components/elements/button/button';
import { underlineLabel } from '@/styles/interaction';

type BrowseFilterClearButtonProps = {
  label: string;
  onClick: () => void;
};

/** 絞り込みの選択を解除する。 */
export const BrowseFilterClearButton = ({
  label,
  onClick,
}: BrowseFilterClearButtonProps) => (
  <Button
    type="button"
    size="sm"
    variant="subtle"
    status="secondary"
    className="group"
    flexShrink="0"
    onClick={onClick}
  >
    <span className={underlineLabel}>{label}</span>
  </Button>
);
