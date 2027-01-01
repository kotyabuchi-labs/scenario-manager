import { MAX_TEMPLATES_PER_USER } from '@/lib/channelTemplates/schema';

export const TEMPLATE_SAVE_FAILED_MESSAGE =
  'テンプレートを保存できませんでした';
export const TEMPLATE_CONFLICT_MESSAGE =
  '別の画面で変更されたため、保存できません。読み込むと、ここでの変更は失われます。';
export const TEMPLATE_LIMIT_MESSAGE = `テンプレートは${MAX_TEMPLATES_PER_USER}件までです。使わないものを削除すると、新しく作れます。`;
export const TEMPLATE_DELETE_FAILED_MESSAGE =
  'テンプレートを削除できませんでした';
export const TEMPLATE_SHARE_FAILED_MESSAGE =
  'テンプレートを共有できませんでした';
export const TEMPLATE_UNSHARE_FAILED_MESSAGE = '共有を止められませんでした';
export const SHARED_TEMPLATE_NOT_FOUND_MESSAGE =
  'テンプレートが見つかりません。ID を確かめてください。';
export const TEMPLATE_IMPORT_FAILED_MESSAGE =
  'テンプレートを追加できませんでした';
export const SHARED_TEMPLATE_READ_FAILED_MESSAGE =
  'テンプレートを読み込めませんでした';
