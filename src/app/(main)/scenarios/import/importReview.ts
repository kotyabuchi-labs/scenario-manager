import { isNil } from 'ramda';

import { parseOptionalNumber } from '../new/_components/schema';
import { secondsToMinutes } from '../playtimeUnits';

import type { ParsedScenario } from '@/lib/scenario-fetcher/types';
import type { ImportFormInput } from './_components/schema';

const READ_FIELDS = {
  name: 'title',
  author: 'author',
  minPlayer: 'minPlayer',
  maxPlayer: 'maxPlayer',
  minPlaytime: 'minPlaytime',
  maxPlaytime: 'maxPlaytime',
} as const satisfies Partial<
  Record<keyof ImportFormInput, keyof ParsedScenario>
>;

const readFieldNames = Object.keys(READ_FIELDS) as (keyof typeof READ_FIELDS)[];

/** 読み込んだ事実情報を、取り込みフォームの初期値に変換する。 */
export const toImportDefaults = (
  parsed: ParsedScenario,
): Omit<ImportFormInput, 'handoutType'> => ({
  name: parsed[READ_FIELDS.name]?.value ?? '',
  author: parsed[READ_FIELDS.author]?.value ?? '',
  minPlayer: parsed[READ_FIELDS.minPlayer]?.value,
  maxPlayer: parsed[READ_FIELDS.maxPlayer]?.value,
  minPlaytime:
    secondsToMinutes(parsed[READ_FIELDS.minPlaytime]?.value) ?? undefined,
  maxPlaytime:
    secondsToMinutes(parsed[READ_FIELDS.maxPlaytime]?.value) ?? undefined,
  scenarioSystemId: '',
  description: '',
  scenarioImage: null,
  scenarioImageUrl: '',
  tagIds: [],
  distributeUrl: parsed.sourceUrl,
  sourceUrl: parsed.sourceUrl,
  sourceType: parsed.sourceType,
});

/** 読み込めた項目を数える。人数と時間は片側の値だけでもそれぞれ1項目と数える。 */
export const countReadItems = (parsed: ParsedScenario) =>
  [
    !isNil(parsed[READ_FIELDS.name]),
    !isNil(parsed[READ_FIELDS.author]),
    !isNil(parsed[READ_FIELDS.minPlayer]) ||
      !isNil(parsed[READ_FIELDS.maxPlayer]),
    !isNil(parsed[READ_FIELDS.minPlaytime]) ||
      !isNil(parsed[READ_FIELDS.maxPlaytime]),
  ].filter(Boolean).length;

/** 読み込み時の値から変更された欄を返す。時間の比較にはフォームと同じ分単位を使う。 */
export const getEditedFields = (
  parsed: ParsedScenario,
  values: Partial<Pick<ImportFormInput, keyof typeof READ_FIELDS>>,
) => {
  const defaults = toImportDefaults(parsed);
  return readFieldNames.filter((field) => {
    if (isNil(parsed[READ_FIELDS[field]])) return false;
    const original = defaults[field];
    const current = values[field];
    return typeof original === 'number'
      ? parseOptionalNumber(current) !== original
      : current !== original;
  });
};

/** ユーザーが選ぶ必須項目のうち、未選択のラベルと状態の文を返す。 */
export const getMissingChoices = (
  values: Partial<Pick<ImportFormInput, 'scenarioSystemId' | 'handoutType'>>,
) => {
  const labels = [];
  if (!values.scenarioSystemId) labels.push('ゲームシステム');
  if (isNil(values.handoutType)) labels.push('ハンドアウト形式');

  return {
    labels,
    message:
      labels.length > 0
        ? `${labels.join('と')}を選んでください`
        : '登録するとシナリオ一覧に並びます',
  };
};

export { READ_FIELDS };
