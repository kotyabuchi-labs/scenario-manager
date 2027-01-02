import type { AnyRouteMatch } from '@tanstack/react-router';

/**
 * いま画面に出ている内容の URL。
 * ルーターの location は、次の画面の読み取りを待つ間に先に変わるので、出ている画面の側から求める。
 */
export const toPathname = (matches: readonly AnyRouteMatch[]) =>
  (matches.at(-1)?.pathname ?? '/').replace(/(?<=.)\/$/, '');

export const toSearchString = (matches: readonly AnyRouteMatch[]): string =>
  matches.at(-1)?.search.raw ?? '';

type RawSearch = { raw?: string };

/**
 * 絞り込みの条件（`?` のあと）は、ルーターに解釈させず、書かれたまま持つ。
 * 既定の解釈では、`1.0` が `1` に、同じ名前の2つ目が配列の文字列に変わる。
 */
export const rawSearch = {
  parseSearch: (search: string) => ({ raw: search.replace(/^\?/, '') }),
  stringifySearch: ({ raw = '' }: RawSearch) => (raw === '' ? '' : `?${raw}`),
};

export type { RawSearch };
