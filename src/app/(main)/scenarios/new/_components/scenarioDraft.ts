import { isNil } from 'ramda';
import { z } from 'zod';

import {
  type ScenarioFormInput,
  type ScenarioFormValues,
  scenarioFormSchema,
} from './schema';

/** ログインし直したあとに戻す入力。画像のファイルはブラウザーに残せないので、選んでいたことだけを残す。 */
const scenarioDraftSchema = z.object({
  values: scenarioFormSchema,
  hadImage: z.boolean(),
});

export type ScenarioDraft = z.infer<typeof scenarioDraftSchema>;

export const parseScenarioDraft = (value: unknown) =>
  scenarioDraftSchema.safeParse(value).data;

export const createScenarioDraft = ({
  scenarioImage,
  ...values
}: ScenarioFormValues): ScenarioDraft => ({
  values,
  hadImage: !isNil(scenarioImage),
});

export const getScenarioDraftNote = ({ hadImage }: ScenarioDraft) =>
  hadImage ? '画像は、もう一度選んでください' : undefined;

/**
 * 検証で空欄が undefined になっているので、入力欄の空の値に戻す。
 * 画像を外したまま送っていたときだけ空にする。新しい画像を選んでいたときは、
 * 選び直さずに保存しても今の画像が消えないように、今の画像（currentImageUrl）を出す。
 */
export const toFormInput = (
  { values, hadImage }: ScenarioDraft,
  currentImageUrl: string,
): ScenarioFormInput => ({
  ...values,
  // 入力欄の型は、空の欄もキーとして持つ
  minPlayer: values.minPlayer,
  maxPlayer: values.maxPlayer,
  minPlaytime: values.minPlaytime,
  maxPlaytime: values.maxPlaytime,
  author: values.author ?? '',
  description: values.description ?? '',
  distributeUrl: values.distributeUrl ?? '',
  scenarioImage: null,
  scenarioImageUrl:
    isNil(values.scenarioImageUrl) && !hadImage ? '' : currentImageUrl,
});
