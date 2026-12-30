import { isNil, isNotNil } from 'ramda';

import {
  DEFAULT_FILTER,
  EXCLUSION_PREFIX,
  scenarioCategories,
  scenarioCategoryLabels,
} from './searchParams';

import type {
  SystemItem,
  TagItem,
} from '@/components/blocks/FilterPanel/interface';
import type { FilterParams, ScenarioCategory } from './searchParams';

const SEARCH_KEYS = {
  author: 'author',
  tag: 'tag',
  tags: 'tags',
  system: 'system',
  systems: 'systems',
  players: 'players',
  time: 'time',
  is: 'is',
} as const;
const EXCLUDED_KEY_DESCRIPTIONS = {
  [SEARCH_KEYS.author]: '作者を除く',
  [SEARCH_KEYS.tags]: 'タグを除く',
  [SEARCH_KEYS.system]: 'システムを除く',
  [SEARCH_KEYS.is]: '分類を除く',
} as const;
const SEARCH_KEY_VALUES = Object.values(SEARCH_KEYS);
const SEARCH_KEY_ALIASES = {
  [SEARCH_KEYS.tag]: SEARCH_KEYS.tags,
  [SEARCH_KEYS.systems]: SEARCH_KEYS.system,
} as const;
const SEARCH_KEY_DESCRIPTIONS = {
  [SEARCH_KEYS.author]: '作者名（部分一致）',
  [SEARCH_KEYS.tags]: 'タグ名（カンマで複数）',
  [SEARCH_KEYS.system]: 'システム名',
  [SEARCH_KEYS.players]: '人数（例 2-4）',
  [SEARCH_KEYS.time]: '時間（例 2-4）',
  [SEARCH_KEYS.is]: '分類',
} as const;

const KEY_SEPARATOR = ':';
const LIST_SEPARATOR = ',';
const RANGE_SEPARATOR = '-';
const OUTPUT_SEPARATOR = ' ';
const TOKEN_SEPARATOR_PATTERN = /\s/u;
const QUOTE = '"';
const ESCAPE = '\\';
const SINGLE_NUMBER_PATTERN = /^\d+$/u;
const RANGE_PATTERN = /^(\d*)-(\d*)$/u;
const MAX_NAME_COMPLETIONS = 8;
const graphemes = new Intl.Segmenter();
const categoryNames = scenarioCategories.map((name) => ({
  name,
  description: scenarioCategoryLabels[name],
}));

type SearchQueryOptions = {
  systems: SystemItem[];
  tags: TagItem[];
};

type NumericRange = {
  min: number | null;
  max: number | null;
};

type UnmatchedSearchQuery = {
  kind: 'tag' | 'system';
  name: string;
};

type TextRange = [start: number, end: number];
type CompletionKind = 'key' | 'tag' | 'system' | 'category';
type SearchCompletionItem = {
  label: string;
  insertText: string;
  description?: string;
  match: TextRange | null;
};
type SearchCompletion = {
  kind: CompletionKind | null;
  isExcluded?: boolean;
  range: TextRange;
  items: SearchCompletionItem[];
  /**
   * カーソル位置の値が既知の名前と完全に一致し、書き終えている。
   * このとき Enter は補完せずに検索する（長い名前の候補は Tab で選べる）
   */
  isComplete: boolean;
};
type SearchQueryHighlight = {
  key: TextRange;
  value: TextRange;
  isUnmatched: boolean;
  isExcluded: boolean;
};

/** ひらがなと、同じ読みのカタカナの文字コードの差 */
const KATAKANA_OFFSET = 0x60;

/**
 * 比べる名前の表記（全角と半角、大文字と小文字、ひらがなとカタカナ）をそろえる。
 * シナリオ名と作者は DB の関数 normalize_search_text が同じ規則でそろえるので、片方を変えたら、もう片方も変える
 */
const normalizeName = (name: string) =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll(/[ぁ-ゖゝゞ]/g, (character) =>
      String.fromCharCode(character.charCodeAt(0) + KATAKANA_OFFSET),
    );

/** 引用符の外にある区切りだけで分割し、元の文字列上の位置を返す。 */
const splitUnquotedRanges = (
  text: string,
  isSeparator: (character: string) => boolean,
): TextRange[] => {
  const ranges: TextRange[] = [];
  let start = 0;
  let isQuoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text.charAt(index);
    if (isQuoted && character === ESCAPE) {
      index += 1;
      continue;
    }

    if (character === QUOTE) {
      isQuoted = !isQuoted;
      continue;
    }

    if (!isQuoted && isSeparator(character)) {
      ranges.push([start, index]);
      start = index + 1;
    }
  }

  ranges.push([start, text.length]);
  return ranges;
};

const getTokenRanges = (text: string) =>
  splitUnquotedRanges(text, (character) =>
    TOKEN_SEPARATOR_PATTERN.test(character),
  ).filter(([start, end]) => start < end);

const tokenize = (text: string) =>
  getTokenRanges(text).map((range) => text.slice(...range));

const decodeQuotedValue = (value: string): string => {
  let decoded = '';
  let isQuoted = false;
  let isEscaped = false;

  for (const character of value) {
    if (isEscaped) {
      decoded += character;
      isEscaped = false;
      continue;
    }

    if (isQuoted && character === ESCAPE) {
      isEscaped = true;
      continue;
    }

    if (character === QUOTE) {
      isQuoted = !isQuoted;
      continue;
    }

    decoded += character;
  }

  if (isEscaped) {
    decoded += ESCAPE;
  }

  return decoded;
};

/** 解決できなかったタグ・システム指定を表示用の構造へ変換する。 */
export const parseUnmatchedSearchQuery = (
  unmatched: string,
): UnmatchedSearchQuery | null => {
  const separatorIndex = unmatched.indexOf(KEY_SEPARATOR);
  if (separatorIndex < 0) return null;

  const key = unmatched.slice(0, separatorIndex).replace(/^-/u, '');
  const name = decodeQuotedValue(
    unmatched.slice(separatorIndex + KEY_SEPARATOR.length),
  );
  if (key === SEARCH_KEYS.tags) return { kind: 'tag', name };
  if (key === SEARCH_KEYS.systems) return { kind: 'system', name };
  return null;
};

const UNMATCHED_TARGET_LABELS = {
  tag: 'タグ',
  system: 'システム',
} as const satisfies Record<UnmatchedSearchQuery['kind'], string>;

/**
 * 見つからない指定（例 `tags:XXX`）を「タグ『XXX』」の形の表示名にする。解釈できない値は null
 */
export const formatUnmatchedTarget = (unmatched: string): string | null => {
  const parsed = parseUnmatchedSearchQuery(unmatched);
  if (isNil(parsed)) return null;
  return `${UNMATCHED_TARGET_LABELS[parsed.kind]}『${parsed.name}』`;
};

const getListItemRanges = (value: string) =>
  splitUnquotedRanges(value, (character) => character === LIST_SEPARATOR);

const parseList = (value: string): string[] =>
  // 入力途中の `tags:` や `tags:A,` の空の項目は、指定がないものとして捨てる
  getListItemRanges(value)
    .map((range) => decodeQuotedValue(value.slice(...range)))
    .filter((item) => item.trim() !== '');

const parseSafeInteger = (value: string): number | null => {
  if (!SINGLE_NUMBER_PATTERN.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
};

const parseRange = (value: string): NumericRange | null => {
  const single = parseSafeInteger(value);
  if (isNotNil(single)) return { min: single, max: single };

  const match = RANGE_PATTERN.exec(value);
  if (isNil(match)) return null;

  const minText = match[1] ?? '';
  const maxText = match[2] ?? '';
  if (minText === '' && maxText === '') return null;

  const min = minText === '' ? null : parseSafeInteger(minText);
  const max = maxText === '' ? null : parseSafeInteger(maxText);
  if ((minText !== '' && isNil(min)) || (maxText !== '' && isNil(max))) {
    return null;
  }
  if (isNotNil(min) && isNotNil(max) && min > max) return null;

  return { min, max };
};

const isScenarioCategory = (value: string): value is ScenarioCategory =>
  scenarioCategories.some((category) => category === value);

const quoteValue = (value: string, shouldForce = false): string => {
  const requiresQuote =
    shouldForce ||
    TOKEN_SEPARATOR_PATTERN.test(value) ||
    value.includes(LIST_SEPARATOR) ||
    value.includes(QUOTE);
  if (!requiresQuote) return value;

  const escaped = value
    .replaceAll(ESCAPE, `${ESCAPE}${ESCAPE}`)
    .replaceAll(QUOTE, `${ESCAPE}${QUOTE}`);
  return `${QUOTE}${escaped}${QUOTE}`;
};

const getCanonicalKey = (key: (typeof SEARCH_KEY_VALUES)[number]) => {
  if (key === SEARCH_KEYS.tag || key === SEARCH_KEYS.systems) {
    return SEARCH_KEY_ALIASES[key];
  }
  return key;
};

const isExcludableKey = (
  key: keyof typeof SEARCH_KEY_DESCRIPTIONS,
): key is keyof typeof EXCLUDED_KEY_DESCRIPTIONS =>
  Object.hasOwn(EXCLUDED_KEY_DESCRIPTIONS, key);

const getSearchSyntax = (token: string) => {
  const separatorIndex = token.indexOf(KEY_SEPARATOR);
  if (separatorIndex < 0) return null;
  const isExcluded = token.startsWith(EXCLUSION_PREFIX);
  const prefix = token
    .slice(isExcluded ? EXCLUSION_PREFIX.length : 0, separatorIndex)
    .toLowerCase();
  const matchedKey = SEARCH_KEY_VALUES.find(
    (searchKey) => searchKey === prefix,
  );
  if (isNil(matchedKey)) return null;
  const key = getCanonicalKey(matchedKey);
  if (isExcluded && !isExcludableKey(key)) return null;
  return {
    key,
    valueStart: separatorIndex + KEY_SEPARATOR.length,
    isExcluded,
  };
};

/** 単独または連続のハイフンは通常の語とし、引用符で始まる値にはコロンも許す。 */
const getExcludedWord = (token: string): string | null => {
  if (!token.startsWith(EXCLUSION_PREFIX)) return null;
  const rawValue = token.slice(EXCLUSION_PREFIX.length);
  if (rawValue.startsWith(EXCLUSION_PREFIX)) return null;
  if (!rawValue.startsWith(QUOTE) && rawValue.includes(KEY_SEPARATOR))
    return null;
  const value = decodeQuotedValue(rawValue);
  return value.trim() === '' ? null : value;
};

const serializeQuery = (query: string, excludedTerms: string[]): string => {
  const tokens = tokenize(query);
  const excludedNames = new Set(excludedTerms.map(normalizeName));
  if (
    query.includes(QUOTE) ||
    tokens.join(OUTPUT_SEPARATOR) !== query ||
    tokens.some((token) => excludedNames.has(normalizeName(token)))
  ) {
    return quoteValue(query, true);
  }

  return tokens
    .map((token) =>
      isNotNil(getSearchSyntax(token)) || isNotNil(getExcludedWord(token))
        ? quoteValue(token, true)
        : token,
    )
    .join(OUTPUT_SEPARATOR);
};

/** 名前から項目を引く表。名前そのものと、表記をそろえた名前の両方で引ける。 */
const buildNameMap = <T extends { name: string }>(
  items: T[],
): Map<string, T> => {
  const result = new Map<string, T>();
  for (const item of items) {
    const normalized = normalizeName(item.name);
    if (!result.has(normalized)) result.set(normalized, item);
  }
  // 表記の違いだけの名前が複数あるときに、同じ名前の項目を引けるよう、あとから上書きする
  for (const item of items) result.set(item.name, item);
  return result;
};

/** 書かれた名前の項目を探す。同じ名前を優先し、無ければ表記の違いだけのものを返す。 */
const findByName = <T>(
  items: ReadonlyMap<string, T>,
  name: string,
): T | undefined => items.get(name) ?? items.get(normalizeName(name));

const formatRange = ({ min, max }: NumericRange): string => {
  if (isNotNil(min) && min === max) return min.toString();
  if (isNil(min)) return `${RANGE_SEPARATOR}${max ?? ''}`;
  if (isNil(max)) return `${min}${RANGE_SEPARATOR}`;
  return `${min}${RANGE_SEPARATOR}${max}`;
};

/**
 * 検索欄の構文をURLと同期できるフィルター条件へ変換する。
 */
export const parseSearchQuery = (
  text: string,
  { systems, tags }: SearchQueryOptions,
): FilterParams => {
  const params = { ...DEFAULT_FILTER };
  let queryTerms: string[] = [];
  const excludedTerms = new Map<string, string>();
  const excludedAuthors = new Map<string, string>();
  const excludedCategories = new Set<ScenarioCategory>();
  const systemByName = buildNameMap(systems);
  const tagByName = buildNameMap(tags);
  const selectedSystems = new Map<string, boolean>();
  const selectedTags = new Map<string, boolean>();
  const unmatched = new Map<string, string>();

  const addQueryTerm = (token: string) => {
    const excluded = getExcludedWord(token);
    if (isNotNil(excluded)) {
      const name = normalizeName(excluded);
      queryTerms = queryTerms.filter((term) => normalizeName(term) !== name);
      excludedTerms.set(name, excluded);
      return;
    }
    const term = decodeQuotedValue(token);
    excludedTerms.delete(normalizeName(term));
    queryTerms.push(term);
  };

  for (const token of tokenize(text)) {
    const syntax = getSearchSyntax(token);
    if (isNil(syntax)) {
      addQueryTerm(token);
      continue;
    }

    const { key, valueStart, isExcluded } = syntax;
    const rawValue = token.slice(valueStart);

    if (key === SEARCH_KEYS.author) {
      const author = decodeQuotedValue(rawValue);
      const name = normalizeName(author);
      if (isExcluded) {
        if (author.trim() === '') continue;
        excludedAuthors.set(name, author);
        if (normalizeName(params.author) === name) params.author = '';
      } else {
        excludedAuthors.delete(name);
        params.author = author;
      }
      continue;
    }

    if (key === SEARCH_KEYS.tags) {
      for (const name of parseList(rawValue)) {
        const tag = findByName(tagByName, name);
        if (isNotNil(tag)) {
          selectedTags.set(tag.tagId, isExcluded);
        } else {
          unmatched.set(
            `${SEARCH_KEYS.tags}${KEY_SEPARATOR}${normalizeName(name)}`,
            `${isExcluded ? EXCLUSION_PREFIX : ''}${SEARCH_KEYS.tags}${KEY_SEPARATOR}${quoteValue(name)}`,
          );
        }
      }
      continue;
    }

    if (key === SEARCH_KEYS.system) {
      for (const name of parseList(rawValue)) {
        const system = findByName(systemByName, name);
        if (isNotNil(system)) {
          selectedSystems.set(system.systemId, isExcluded);
        } else {
          unmatched.set(
            `${SEARCH_KEYS.systems}${KEY_SEPARATOR}${normalizeName(name)}`,
            `${isExcluded ? EXCLUSION_PREFIX : ''}${SEARCH_KEYS.systems}${KEY_SEPARATOR}${quoteValue(name)}`,
          );
        }
      }
      continue;
    }

    if (key === SEARCH_KEYS.players || key === SEARCH_KEYS.time) {
      const range = parseRange(decodeQuotedValue(rawValue));
      if (isNil(range)) {
        queryTerms.push(decodeQuotedValue(token));
        continue;
      }
      if (key === SEARCH_KEYS.players) {
        params.minPlayer = range.min;
        params.maxPlayer = range.max;
      } else {
        params.minPlaytime = range.min;
        params.maxPlaytime = range.max;
      }
      continue;
    }

    if (key === SEARCH_KEYS.is) {
      const category = decodeQuotedValue(rawValue);
      if (isScenarioCategory(category)) {
        if (isExcluded) {
          excludedCategories.add(category);
          if (params.is === category) params.is = null;
        } else {
          excludedCategories.delete(category);
          params.is = category;
        }
      } else {
        addQueryTerm(token);
      }
    }
  }

  params.systems = [...selectedSystems]
    .filter(([, excluded]) => !excluded)
    .map(([id]) => id);
  params.notSystems = [...selectedSystems]
    .filter(([, excluded]) => excluded)
    .map(([id]) => id);
  params.tags = [...selectedTags]
    .filter(([, excluded]) => !excluded)
    .map(([id]) => id);
  params.notTags = [...selectedTags]
    .filter(([, excluded]) => excluded)
    .map(([id]) => id);
  params.q = queryTerms.join(OUTPUT_SEPARATOR);
  params.notQ = [...excludedTerms.values()];
  params.notAuthor = [...excludedAuthors.values()];
  params.notIs = [...excludedCategories];
  params.unmatched = [...unmatched.values()];
  return params;
};

/**
 * URLと同期しているフィルター条件を検索欄の構文へ変換する。
 */
export const serializeSearchQuery = (
  params: FilterParams,
  { systems, tags }: SearchQueryOptions,
): string => {
  const parts: string[] = [];
  const systemById = new Map(
    systems.map((system) => [system.systemId, system] as const),
  );
  const tagById = new Map(tags.map((tag) => [tag.tagId, tag] as const));

  if (params.q !== '') parts.push(serializeQuery(params.q, params.notQ));
  for (const word of params.notQ) {
    parts.push(
      EXCLUSION_PREFIX +
        quoteValue(
          word,
          word.startsWith(EXCLUSION_PREFIX) || word.includes(KEY_SEPARATOR),
        ),
    );
  }
  if (params.author !== '') {
    parts.push(
      `${SEARCH_KEYS.author}${KEY_SEPARATOR}${quoteValue(params.author)}`,
    );
  }
  for (const author of params.notAuthor) {
    parts.push(
      `${EXCLUSION_PREFIX}${SEARCH_KEYS.author}${KEY_SEPARATOR}${quoteValue(author)}`,
    );
  }

  const addNames = (
    key: string,
    ids: string[],
    items: Map<string, { name: string }>,
  ) => {
    const names = ids
      .map((id) => items.get(id))
      .filter(isNotNil)
      .map(({ name }) => quoteValue(name));
    if (names.length > 0) {
      parts.push(`${key}${KEY_SEPARATOR}${names.join(LIST_SEPARATOR)}`);
    }
  };
  addNames(SEARCH_KEYS.system, params.systems, systemById);
  addNames(
    EXCLUSION_PREFIX + SEARCH_KEYS.system,
    params.notSystems,
    systemById,
  );
  addNames(SEARCH_KEYS.tags, params.tags, tagById);
  addNames(EXCLUSION_PREFIX + SEARCH_KEYS.tags, params.notTags, tagById);

  if (isNotNil(params.minPlayer) || isNotNil(params.maxPlayer)) {
    parts.push(
      `${SEARCH_KEYS.players}${KEY_SEPARATOR}${formatRange({
        min: params.minPlayer,
        max: params.maxPlayer,
      })}`,
    );
  }

  if (isNotNil(params.minPlaytime) || isNotNil(params.maxPlaytime)) {
    parts.push(
      `${SEARCH_KEYS.time}${KEY_SEPARATOR}${formatRange({
        min: params.minPlaytime,
        max: params.maxPlaytime,
      })}`,
    );
  }

  if (isNotNil(params.is)) {
    parts.push(`${SEARCH_KEYS.is}${KEY_SEPARATOR}${params.is}`);
  }
  for (const category of params.notIs) {
    parts.push(
      `${EXCLUSION_PREFIX}${SEARCH_KEYS.is}${KEY_SEPARATOR}${category}`,
    );
  }

  parts.push(...params.unmatched);
  return parts.join(OUTPUT_SEPARATOR);
};

/** 確定条件を、末尾に語を足せる形で検索欄に表示する。 */
export const formatCommittedSearchQuery = (
  params: FilterParams,
  options: SearchQueryOptions,
): string => {
  const query = serializeSearchQuery(params, options).trimEnd();
  return query === '' ? query : query + OUTPUT_SEPARATOR;
};

const getKeyCompletions = (
  input: string,
  isExcluded: boolean,
): SearchCompletionItem[] => {
  if (input === '') return [];
  const offset = isExcluded ? EXCLUSION_PREFIX.length : 0;
  const prefix = input.slice(offset);
  const keys = new Set(
    SEARCH_KEY_VALUES.filter((key) => key.startsWith(prefix)).map(
      getCanonicalKey,
    ),
  );

  return [...keys].flatMap((key) => {
    if (isExcluded && !isExcludableKey(key)) return [];
    const label = `${isExcluded ? EXCLUSION_PREFIX : ''}${key}${KEY_SEPARATOR}`;
    return [
      {
        label,
        insertText: label,
        description:
          isExcluded && isExcludableKey(key)
            ? EXCLUDED_KEY_DESCRIPTIONS[key]
            : SEARCH_KEY_DESCRIPTIONS[key],
        match:
          prefix === ''
            ? null
            : [offset, offset + Math.min(prefix.length, key.length)],
      },
    ];
  });
};

/** 正規化で文字数が変わっても、元のラベルの書記素全体を強調する。 */
const getNameMatch = (
  name: string,
  offset: number,
  length: number,
): TextRange | null => {
  if (length === 0) return null;
  const end = offset + length;
  let normalizedOffset = 0;
  let start = 0;

  for (const { segment, index } of graphemes.segment(name)) {
    if (normalizedOffset <= offset) start = index;
    normalizedOffset += normalizeName(segment).length;
    if (normalizedOffset >= end) return [start, index + segment.length];
  }
  return null;
};

const getNameCompletions = (
  names: readonly { name: string; description?: string }[],
  prefix: string,
  isAtEnd: boolean,
  selectedNames: ReadonlySet<string> = new Set(),
): SearchCompletionItem[] => {
  const startsWith: SearchCompletionItem[] = [];
  const includes: SearchCompletionItem[] = [];
  const shouldHideExact = isAtEnd && prefix !== '';

  for (const { name, description } of names) {
    const normalized = normalizeName(name);
    // 書き終えた名前そのものは候補から外すが、それを含む長い名前（Cthulhu → Cthulhu神話）は残す
    if (shouldHideExact && normalized === prefix) continue;
    const offset = normalized.indexOf(prefix);
    if (offset < 0 || selectedNames.has(name)) continue;
    const matches = offset === 0 ? startsWith : includes;
    if (matches.length === MAX_NAME_COMPLETIONS) continue;
    matches.push({
      label: name,
      insertText: quoteValue(name),
      match: getNameMatch(name, offset, prefix.length),
      ...(isNotNil(description) ? { description } : {}),
    });
    if (startsWith.length === MAX_NAME_COMPLETIONS) break;
  }

  return [...startsWith, ...includes].slice(0, MAX_NAME_COMPLETIONS);
};

/** カーソル位置のキーまたは値の補完候補と、差し替える範囲を返す。 */
export const getSearchCompletions = (
  text: string,
  caret: number,
  { systems, tags }: SearchQueryOptions,
): SearchCompletion => {
  const tokenRange = getTokenRanges(text).find(
    ([start, end]) => start <= caret && caret <= end,
  );
  const empty: SearchCompletion = {
    kind: null,
    range: [caret, caret],
    items: [],
    isComplete: false,
  };
  if (isNil(tokenRange)) return empty;

  const [start, end] = tokenRange;
  const token = text.slice(start, end);
  if (!token.includes(KEY_SEPARATOR)) {
    const prefix = token.slice(0, caret - start).toLowerCase();
    const isExcluded = prefix.startsWith(EXCLUSION_PREFIX);
    return {
      kind: 'key',
      range: tokenRange,
      items: getKeyCompletions(prefix, isExcluded),
      ...(isExcluded ? { isExcluded } : {}),
      isComplete: false,
    };
  }

  const syntax = getSearchSyntax(token);
  if (isNil(syntax)) return empty;
  const valueStart = start + syntax.valueStart;
  if (caret < valueStart) return empty;
  const value = text.slice(valueStart, end);

  if (syntax.key === SEARCH_KEYS.is) {
    const partial = decodeQuotedValue(text.slice(valueStart, caret));
    const isComplete = caret === end && isScenarioCategory(partial);
    return {
      kind: 'category',
      range: [valueStart, end],
      items: getNameCompletions(
        categoryNames,
        normalizeName(partial),
        isComplete,
      ),
      isComplete,
    };
  }

  const isTag = syntax.key === SEARCH_KEYS.tags;
  if (!isTag && syntax.key !== SEARCH_KEYS.system) return empty;

  const valueCaret = caret - valueStart;
  const ranges = getListItemRanges(value);
  const itemRange = ranges.find(
    ([itemStart, itemEnd]) => itemStart <= valueCaret && valueCaret <= itemEnd,
  );
  if (isNil(itemRange)) return empty;

  const [itemStart, itemEnd] = itemRange;
  const prefix = normalizeName(
    decodeQuotedValue(value.slice(itemStart, valueCaret)),
  );
  const names: { name: string }[] = isTag ? tags : systems;
  const namesByName = buildNameMap(names);
  // 書かれた名前が指す項目だけを外す。表記の違いだけの別の項目は候補に残す
  const selectedNames = new Set(
    ranges
      .filter((range) => range !== itemRange)
      .map((range) => decodeQuotedValue(value.slice(...range)))
      .map((name) => findByName(namesByName, name)?.name)
      .filter(isNotNil),
  );
  const isAtItemEnd = valueCaret === itemEnd;
  return {
    kind: isTag ? 'tag' : 'system',
    range: [valueStart + itemStart, valueStart + itemEnd],
    items: getNameCompletions(names, prefix, isAtItemEnd, selectedNames),
    isComplete:
      isAtItemEnd &&
      prefix !== '' &&
      names.some(({ name }) => normalizeName(name) === prefix),
  };
};

/** 候補を指定範囲に差し込み、次の入力位置を返す。 */
export const applySearchCompletion = (
  text: string,
  { range: [start, end], kind }: SearchCompletion,
  { insertText }: SearchCompletionItem,
): { text: string; caret: number } => {
  let suffix = text.slice(end);
  let caret = start + insertText.length;
  // 後ろに同じ語のリスト項目がある場合は構文を保ち、区切りのカンマを残す。
  if (kind !== 'key' && !suffix.startsWith(LIST_SEPARATOR)) {
    if (TOKEN_SEPARATOR_PATTERN.test(suffix.charAt(0)))
      suffix = suffix.slice(1);
    suffix = OUTPUT_SEPARATOR + suffix;
    caret += OUTPUT_SEPARATOR.length;
  }
  return { text: text.slice(0, start) + insertText + suffix, caret };
};

/** 検索構文のキーと値の位置、および未登録の名前を含むかどうかを返す。 */
export const getSearchQueryHighlights = (
  text: string,
  { systems, tags }: SearchQueryOptions,
): SearchQueryHighlight[] => {
  const ranges: SearchQueryHighlight[] = [];
  const tagsByName = buildNameMap(tags);
  const systemsByName = buildNameMap(systems);

  for (const [start, end] of getTokenRanges(text)) {
    const token = text.slice(start, end);
    const syntax = getSearchSyntax(token);
    if (isNil(syntax)) {
      if (isNotNil(getExcludedWord(token))) {
        const valueStart = start + EXCLUSION_PREFIX.length;
        ranges.push({
          key: [start, valueStart],
          value: [valueStart, end],
          isUnmatched: false,
          isExcluded: true,
        });
      }
      continue;
    }

    const valueStart = start + syntax.valueStart;
    const value = text.slice(valueStart, end);
    const { key } = syntax;
    const names: ReadonlyMap<string, { name: string }> =
      key === SEARCH_KEYS.tags ? tagsByName : systemsByName;
    const isUnmatched =
      (key === SEARCH_KEYS.tags || key === SEARCH_KEYS.system) &&
      parseList(value).some((name) => isNil(findByName(names, name)));

    if (value !== '') {
      if (
        key === SEARCH_KEYS.is &&
        !isScenarioCategory(decodeQuotedValue(value))
      ) {
        continue;
      }
      if (
        (key === SEARCH_KEYS.players || key === SEARCH_KEYS.time) &&
        isNil(parseRange(decodeQuotedValue(value)))
      ) {
        continue;
      }
    }
    ranges.push({
      key: [start, valueStart],
      value: [valueStart, end],
      isUnmatched,
      isExcluded: syntax.isExcluded,
    });
  }
  return ranges;
};

export type { SearchCompletionItem, SearchQueryOptions, UnmatchedSearchQuery };
