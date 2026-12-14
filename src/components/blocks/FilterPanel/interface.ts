import type { ScenarioCategoryCounts } from '@/app/(main)/scenarios/interface';
import type {
  FilterParams,
  ScenarioCategory,
} from '@/app/(main)/scenarios/searchParams';

export type SystemItem = {
  systemId: string;
  name: string;
};

export type TagItem = {
  tagId: string;
  name: string;
};

/** チップ・チェックボックスに並べる選択肢（システム・タグ共通） */
export type FilterOption = {
  id: string;
  name: string;
};

export type FilterOptionGroup = 'systems' | 'tags';
export type FilterOptionState = 'none' | 'include' | 'exclude';
/**
 * FilterPanel が依存する共通インターフェース
 * useFilterState / useFilterDraft の両方がこの型を満たす
 */
export type FilterStateBase = {
  mode: 'immediate' | 'draft';
  params: FilterParams;
  activeFilterCount: number;
  setOption: (
    group: FilterOptionGroup,
    id: string,
    state: FilterOptionState,
  ) => void;
  setCategory: (category: ScenarioCategory | null) => void;
  setPlayerRange: (min: number | null, max: number | null) => void;
  setPlaytimeRange: (min: number | null, max: number | null) => void;
  clearAll: () => void;
  /** ドラフトモード時のみ存在。検索ボタン押下でURLに一括反映 */
  commit?: () => boolean;
};

/** sidebar: 一覧上部・重ねて開くパネル用のチップ表示 / bottomsheet: モバイルのシート / panel: PC の常設絞り込みパネル（チェックボックスの縦リスト） */
export type FilterPanelVariant = 'sidebar' | 'bottomsheet' | 'panel';

export type FilterPanelProps = {
  /** 表示バリアント */
  variant?: FilterPanelVariant;
  /** 利用可能なシステム一覧 */
  systems: SystemItem[];
  /** 利用可能なタグ一覧 */
  tags: TagItem[];
  /** フィルター状態（useFilterState / useFilterDraft から取得） */
  filterState: FilterStateBase;
  /** ボトムシートを閉じるコールバック（variant='bottomsheet'時のみ使用） */
  onClose?: () => void;
  /** システム選択セクションの表示制御（デフォルト: true） */
  showSystems?: boolean;
  /** パネル内「フィルターをクリア」ボタンの表示制御（デフォルト: true） */
  showClear?: boolean;
  /** 分類ごとの件数。指定時だけ分類セクションを表示する */
  categoryCounts?: ScenarioCategoryCounts | undefined;
  /** 個人の分類を利用できないときにログインを促す */
  onRequireLogin?: (() => void) | undefined;
};
