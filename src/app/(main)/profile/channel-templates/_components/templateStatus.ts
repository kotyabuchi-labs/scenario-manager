import { isNil } from 'ramda';

import type { ProfileFormFooterProps } from '../../_components/ProfileFormFooter';
import type { TemplateIssues } from './templateIssues';
import type { SaveFeedback } from './useSaveTemplate';

type TemplateStatusInput = {
  issues: TemplateIssues;
  /** 名前の欄を触る前は、空でも誤りとして知らせない */
  isNameTouched: boolean;
  isDirty: boolean;
  isPending: boolean;
  isSaved: boolean;
  feedback: SaveFeedback | null;
};

/** 直すまで保存できない理由。無ければ undefined */
export const findSaveBlocker = ({
  issues,
  isNameTouched,
}: Pick<TemplateStatusInput, 'issues' | 'isNameTouched'>) => {
  const hasFieldIssue =
    (isNameTouched && !isNil(issues.name)) ||
    issues.channels.some(({ name, slots }) => !isNil(name) || !isNil(slots));
  return hasFieldIssue ? '入力内容を直すと保存できます' : issues.list;
};

/** 下の段に出す、保存の状態 */
export const getTemplateStatus = ({
  issues,
  isNameTouched,
  isDirty,
  isPending,
  isSaved,
  feedback,
}: TemplateStatusInput): ProfileFormFooterProps['status'] => {
  const blocker = findSaveBlocker({ issues, isNameTouched });
  if (!isNil(blocker)) return { tone: 'error', message: blocker };
  if (isPending) {
    return { tone: 'neutral', message: 'テンプレートを保存しています' };
  }
  if (feedback?.status === 'failed' || feedback?.status === 'conflict') {
    return { tone: 'error', message: feedback.message };
  }
  if (isDirty) {
    return {
      tone: 'dirty',
      message:
        '未保存の変更があります。保存しても、作成済みのチャンネルは変わりません',
    };
  }
  if (feedback?.status === 'saved') {
    return {
      tone: 'success',
      message: '保存しました。次に作るチャンネルから使われます',
    };
  }
  return isSaved
    ? { tone: 'neutral', message: '変更はありません' }
    : { tone: 'neutral', message: 'まだ保存していないテンプレートです' };
};
