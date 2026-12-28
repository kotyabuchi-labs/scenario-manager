/** 戻る・進むを止めるために使う、Navigation API の一部。TypeScript の DOM の型にはまだ無い。 */
type Navigation = EventTarget & {
  currentEntry: { index: number } | null;
};
type NavigateEvent = Event & {
  navigationType: 'push' | 'reload' | 'replace' | 'traverse';
  destination: { index: number };
};

/** 対応していないブラウザーでは null を返す。 */
export const getNavigation = (): Navigation | null =>
  'navigation' in window ? (window.navigation as Navigation) : null;

/** 戻る・進むによる移動なら、今の履歴から何件動くか（戻るは負の数）を返す。ほかの移動は null。 */
export const findTraverseDelta = (event: Event): number | null => {
  const { navigationType, destination } = event as NavigateEvent;
  const current = getNavigation()?.currentEntry;
  if (navigationType !== 'traverse' || !current) return null;
  return destination.index - current.index;
};
