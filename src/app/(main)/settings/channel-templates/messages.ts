import { MAX_TEMPLATES_PER_USER } from '@/lib/channelTemplates/schema';

export const TEMPLATE_SAVE_FAILED_MESSAGE =
  'テンプレートを保存できませんでした。編集の内容はそのままです。時間をおいて、もう一度お試しください。';
export const TEMPLATE_CONFLICT_MESSAGE =
  '別の画面で変更されたため、保存できません。読み込むと、ここでの変更は失われます。';
export const TEMPLATE_LIMIT_MESSAGE = `テンプレートは${MAX_TEMPLATES_PER_USER}件までです。使わないものを削除すると、新しく作れます。`;
export const TEMPLATE_DELETE_FAILED_MESSAGE =
  'テンプレートを削除できませんでした。時間をおいて、もう一度お試しください。';
export const TEMPLATE_SHARE_FAILED_MESSAGE =
  'テンプレートを共有できませんでした。時間をおいて、もう一度お試しください。';
export const TEMPLATE_UNSHARE_FAILED_MESSAGE =
  '共有を止められませんでした。時間をおいて、もう一度お試しください。';
export const TEMPLATE_LIMIT_REACHED_MESSAGE = `テンプレートが上限の${MAX_TEMPLATES_PER_USER}件に達しています。`;
export const SHARED_TEMPLATE_NOT_FOUND_MESSAGE =
  'テンプレートが見つかりません。ID を確かめてください。';
export const TEMPLATE_IMPORT_FAILED_SUMMARY =
  'テンプレートを追加できませんでした';
export const TEMPLATE_IMPORT_FAILED_MESSAGE = `${TEMPLATE_IMPORT_FAILED_SUMMARY}。時間をおいて、もう一度お試しください。`;
export const SHARED_TEMPLATE_READ_FAILED_SUMMARY =
  'テンプレートを読み込めませんでした';
export const SHARED_TEMPLATE_READ_FAILED_MESSAGE = `${SHARED_TEMPLATE_READ_FAILED_SUMMARY}。時間をおいて、もう一度お試しください。`;
