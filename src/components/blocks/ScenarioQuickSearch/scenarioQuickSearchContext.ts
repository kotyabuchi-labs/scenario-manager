'use client';

import { createContext, useContext } from 'react';

import type { RefObject } from 'react';

/** returnFocusRef は、閉じたあとのフォーカスの戻り先。渡さなければ、開く前にフォーカスがあった要素に戻る。 */
type OpenScenarioQuickSearch = (
  returnFocusRef?: RefObject<HTMLElement | null>,
) => void;

export const ScenarioQuickSearchContext =
  createContext<OpenScenarioQuickSearch>(() => {});

/** シナリオのクイック検索を開く関数を返す。 */
export const useScenarioQuickSearchDialog = () =>
  useContext(ScenarioQuickSearchContext);

export type { OpenScenarioQuickSearch };
