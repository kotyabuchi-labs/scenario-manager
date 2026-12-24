'use client';

import { preload } from 'react-dom';

type InitialFetchPreloadProps = {
  /** クライアントの取得と同じ、API の URL */
  urls: string[];
};

/**
 * 一覧の API を、最初の HTML を返すときだけ先読みする。
 *
 * Server Component で `preload` を呼ぶと、画面の中の移動でもブラウザが先読みする。
 * 一覧が取得済みだとその応答は使われずに残り、あとで取り直したときに、
 * サーバーではなく残った古い応答が返る。
 */
export const InitialFetchPreload = ({ urls }: InitialFetchPreloadProps) => {
  if (typeof window !== 'undefined') return null;

  for (const url of urls) {
    preload(url, { as: 'fetch', crossOrigin: 'anonymous' });
  }
  return null;
};

export type { InitialFetchPreloadProps };
