import type { ScenarioFormInput } from '../../new/_components/schema';
import type { ScenarioDetail } from '../interface';

/** 今のシナリオを、フォームの欄の値にする。 */
export const toFormValues = ({
  name,
  scenarioSystemId,
  handoutType,
  author,
  description,
  minPlayer,
  maxPlayer,
  minPlaytime,
  maxPlaytime,
  scenarioImageUrl,
  distributeUrl,
  tags,
}: ScenarioDetail): ScenarioFormInput => ({
  name,
  scenarioSystemId,
  handoutType,
  author: author ?? '',
  description: description ?? '',
  minPlayer: minPlayer ?? undefined,
  maxPlayer: maxPlayer ?? undefined,
  minPlaytime: minPlaytime ?? undefined,
  maxPlaytime: maxPlaytime ?? undefined,
  scenarioImage: null,
  scenarioImageUrl: scenarioImageUrl ?? '',
  distributeUrl: distributeUrl ?? '',
  tagIds: tags.map(({ tagId }) => tagId),
});
