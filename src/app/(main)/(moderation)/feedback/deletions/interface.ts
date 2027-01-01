import type { Tables } from '@/db/types';
import type { CamelCaseKeys } from '@/lib/supabase/transform';

/** 退会した人は null */
type DeletionUser = Pick<Tables<'users'>, 'nickname'> | null;

type FeedbackDeletion = Omit<
  CamelCaseKeys<Tables<'feedback_deletions'>>,
  'feedbackId' | 'authorId' | 'deletedBy'
> & {
  author: DeletionUser;
  moderator: DeletionUser;
};

export type { FeedbackDeletion };
