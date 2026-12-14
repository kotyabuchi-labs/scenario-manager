import { cva } from '@/styled-system/css';

import type { BadgeVariant } from '@/components/elements/badge';
import type { Enums } from '@/db/types';

export const feedbackStatusBadgeVariant = {
  NEW: 'neutral',
  TRIAGED: 'warning',
  PLANNED: 'neutral',
  IN_PROGRESS: 'success',
  DONE: 'success',
  WONT_FIX: 'error',
  DUPLICATE: 'neutral',
} satisfies Record<Enums<'feedback_status'>, BadgeVariant>;

export const feedbackStatusTone = cva({
  variants: {
    status: {
      NEW: { bg: 'bg.tint', color: 'text.body' },
      TRIAGED: { bg: 'warning.subtle', color: 'warning.text' },
      PLANNED: { bg: 'purple.subtle', color: 'text.title' },
      IN_PROGRESS: { bg: 'info.subtle', color: 'info.text' },
      DONE: { bg: 'primary.subtle', color: 'text.success' },
      WONT_FIX: { bg: 'error.subtle', color: 'error.text' },
      DUPLICATE: { bg: 'bg.tint', color: 'text.secondary' },
    },
  },
});
