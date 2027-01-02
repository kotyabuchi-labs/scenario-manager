import { notFound } from '@tanstack/react-router';
import { hc } from 'hono/client';

import type { ScenarioDetailViewModel } from '@/app/(main)/scenarios/[id]/viewModel';
import type { Api } from '../worker/index';

// URL を変えたら、先に呼んでいる index.html も合わせる
const api = hc<Api>('/api');

/** 失敗の応答を例外に変え、成功のときだけ中身を返す */
const ensureOk = <T extends { ok: boolean; status: number; url: string }>(
  response: T,
) => {
  if (response.status === 404) throw notFound();
  if (!response.ok)
    throw new Error(`${response.url} の応答が ${response.status} でした`);
  return response as Extract<T, { ok: true }>;
};

export const getViewer = async () => ensureOk(await api.me.$get()).json();

export const getScenarioMasters = async () =>
  ensureOk(await api.scenarios.masters.$get()).json();

export const getScenarioDetail = async (
  id: string,
  signal?: AbortSignal,
): Promise<ScenarioDetailViewModel> =>
  ensureOk(
    await api.scenarios[':id'].$get(
      { param: { id } },
      signal === undefined ? {} : { init: { signal } },
    ),
  ).json();
