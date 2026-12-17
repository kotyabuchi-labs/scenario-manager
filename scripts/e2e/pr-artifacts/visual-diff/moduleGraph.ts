import { isNil } from 'ramda';

import type { PreviewStats } from './affectedStories';

type Graph = ReadonlyMap<string, readonly string[]>;

/**
 * preview-stats.json から import の辺を作る。
 * importers: 依存先 → それを import している側（変更が届く Story をさかのぼる）。
 * dependencies: import している側 → 依存先（Story が依存するファイルをたどる）。
 */
export const buildGraph = (
  stats: PreviewStats,
  direction: 'importers' | 'dependencies',
): Graph => {
  const graph = new Map<string, string[]>();
  const add = (from: string, to: string) => {
    const list = graph.get(from) ?? [];
    list.push(to);
    graph.set(from, list);
  };
  for (const module of stats.modules)
    for (const { moduleName } of module.reasons)
      if (direction === 'importers') add(module.name, moduleName);
      else add(moduleName, module.name);
  return graph;
};

/** 1つのモジュールから辺をたどり、届くモジュールをすべて集める（自分を含む）。 */
export const reach = (graph: Graph, start: string): Set<string> => {
  const reached = new Set([start]);
  const queue = [start];
  for (let current = queue.shift(); !isNil(current); current = queue.shift())
    for (const next of graph.get(current) ?? []) {
      if (reached.has(next)) continue;
      reached.add(next);
      queue.push(next);
    }
  return reached;
};
