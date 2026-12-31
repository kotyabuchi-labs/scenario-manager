import { MAX_TEMPLATES_PER_USER } from '@/lib/channelTemplates/schema';

export const TEMPLATE_SAVE_FAILED_MESSAGE =
  'テンプレートを保存できませんでした。編集の内容はそのままです。時間をおいて、もう一度お試しください。';
export const TEMPLATE_CONFLICT_MESSAGE =
  '別の画面で変更されたため、保存できません。読み込むと、ここでの変更は失われます。';
export const TEMPLATE_LIMIT_MESSAGE = `テンプレートは${MAX_TEMPLATES_PER_USER}件までです。使わないものを削除すると、新しく作れます。`;
export const TEMPLATE_DELETE_FAILED_MESSAGE =
  'テンプレートを削除できませんでした。時間をおいて、もう一度お試しください。';
