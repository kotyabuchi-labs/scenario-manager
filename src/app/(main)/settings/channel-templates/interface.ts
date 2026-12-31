import type { ChannelTemplatePresetId } from '@/lib/channelTemplates/presets';
import type { ChannelTemplate } from '@/lib/channelTemplates/schema';
import type { OwnChannelTemplate } from '@/lib/channelTemplates/templateChoices';

/** 保存済みのテンプレート */
type SavedChannelTemplate = OwnChannelTemplate & {
  /** 別の画面で先に変わったかを、保存するときに確かめるための版 */
  updatedAt: string;
};

/** 新しく作るテンプレートの元 */
type TemplateSource = 'blank' | ChannelTemplatePresetId;

/** 編集の欄に出すもの */
type TemplateSelection =
  | { status: 'none' }
  | { status: 'not-found' }
  | {
      status: 'saved';
      template: SavedChannelTemplate;
      /** 削除すると「標準」に変わるセッションの数。取得できなければ null */
      sessionCount: number | null;
    }
  | { status: 'new'; source: TemplateSource; draft: ChannelTemplate };

export type { SavedChannelTemplate, TemplateSelection, TemplateSource };
