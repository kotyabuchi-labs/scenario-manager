import type { ScenarioRow, ScenarioSystemRow, TagRow } from '@/db/helpers';
import type { ScenarioFormValues } from './new/_components/schema';
import type { ScenarioCategory } from './searchParams';

// 基本型
type Scenario = ScenarioRow;
type ScenarioSystem = ScenarioSystemRow;
type Tag = TagRow;

// ページ固有の型（リレーション込み）
type ScenarioWithRelations = Scenario & {
  system: ScenarioSystem;
  scenarioTags?: { tag: Tag }[];
  tags?: Tag[];
  averageRating?: number | null;
  reviewCount?: number;
};

// 検索する範囲。端が無い側は制限なし
type SearchRange = { min?: number; max?: number };

// 検索パラメータ
type SearchParams = {
  systemIds?: string[];
  playerCount?: SearchRange;
  playtime?: SearchRange;
  tagIds?: string[];
  scenarioName?: string;
  authorName?: string;
  category?: ScenarioCategory;
  hasUnmatched?: boolean;
  excludedSystemIds?: string[];
  excludedTagIds?: string[];
  excludedAuthorNames?: string[];
  excludedScenarioNames?: string[];
  excludedCategories?: ScenarioCategory[];
};

// ソートオプション
type SortOption = 'newest' | 'oldest' | 'playtime_asc' | 'playtime_desc';

// 分類ごとの件数。ログインしないと使えない分類は null、使えるが件数を取得できなかった分類は unavailable
type ScenarioCategoryCount = number | 'unavailable' | null;

type ScenarioCategoryCounts = {
  all: ScenarioCategoryCount;
  fav: ScenarioCategoryCount;
  played: ScenarioCategoryCount;
  unplayed: ScenarioCategoryCount;
};

type ScenarioListItem = ScenarioWithRelations &
  Pick<ScenarioCardData, 'isFavorite'>;

// 検索結果
type SearchResult = {
  scenarios: ScenarioListItem[];
  totalCount: number;
  categoryCounts: ScenarioCategoryCounts;
};

// シナリオの登録と編集で保存する入力
type ScenarioInput = Omit<ScenarioFormValues, 'scenarioImage'>;

/** 編集の入力。keepsImage は、画面で画像を変えなかったこと（scenarioImageUrl は使わない）。 */
type ScenarioUpdateInput = ScenarioInput & { keepsImage: boolean };

type CardTag = Pick<Tag, 'tagId' | 'name' | 'color'>;

type ScenarioCardData = Pick<
  Scenario,
  | 'scenarioId'
  | 'name'
  | 'scenarioImageUrl'
  | 'description'
  | 'minPlayer'
  | 'maxPlayer'
  | 'minPlaytime'
  | 'maxPlaytime'
> & {
  /** 閲覧者のお気に入り。確認できなかったときは null（未登録と区別する） */
  isFavorite: boolean | null;
  system: Pick<ScenarioSystem, 'name' | 'color'>;
  tags?: CardTag[];
  scenarioTags?: { tag: CardTag }[];
};

// Props型
type ScenarioCardProps = {
  scenario: Omit<ScenarioCardData, 'scenarioId'> &
    Partial<Pick<ScenarioCardData, 'scenarioId'>>;
  listHref?: string;
  titleLevel?: 'h2' | 'h3';
};

type ScenarioListProps = {
  scenarios: ScenarioListItem[];
  isLoading?: boolean;
  listHref: string;
};

export type {
  Scenario,
  ScenarioSystem,
  Tag,
  ScenarioWithRelations,
  ScenarioListItem,
  SearchParams,
  SearchRange,
  SortOption,
  ScenarioCategoryCount,
  ScenarioCategoryCounts,
  SearchResult,
  ScenarioInput,
  ScenarioUpdateInput,
  ScenarioCardProps,
  ScenarioCardData,
  ScenarioListProps,
};
