import type { ChannelTemplatePresetId } from '@/lib/channelTemplates/presets';
import type { ChannelTemplate } from '@/lib/channelTemplates/schema';
import type { OwnChannelTemplate } from '@/lib/channelTemplates/templateChoices';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { Result } from '@/types/result';

/** 保存済みのテンプレート */
type SavedChannelTemplate = OwnChannelTemplate & {
  /** 別の画面で先に変わったかを、保存するときに確かめるための版 */
  updatedAt: string;
  /** 共有中の ID。共有していなければ null */
  shareId: string | null;
};

/** ID を知っている人に見せる、共有中のテンプレート */
type SharedChannelTemplate = ChannelTemplate & {
  ownerName: string;
};

/** 共有中のテンプレートを読めなかった理由 */
type SharedTemplateFailure = SaveFailure & {
  /** ID が違うか、共有が止まっているとき。入力を直せば読める */
  isNotFound?: true;
};

/** 開いた共有リンクの ID と、それを読んだ結果 */
type OpenedShareLink = {
  input: string;
  result: Result<SharedChannelTemplate, SharedTemplateFailure>;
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

export type {
  OpenedShareLink,
  SavedChannelTemplate,
  SharedChannelTemplate,
  SharedTemplateFailure,
  TemplateSelection,
  TemplateSource,
};
