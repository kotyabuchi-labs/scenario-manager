'use client';

import { lazy, Suspense } from 'react';

// next/dynamic（ssr: false）で root layout に載せると、Turbopack の開発ビルドで
// このチャンクの名前が内容と無関係に入れ替わり続け、layout の更新と判定されて全画面リロードが止まらなくなる。
// React.lazy なら通常の動的 import として扱われ、名前が安定する。本番では描画しないので読み込まれない
const Agentation = lazy(() =>
  import('agentation').then((mod) => ({ default: mod.Agentation })),
);

export const DevTools = () => {
  if (process.env.NODE_ENV !== 'development') return null;
  return (
    <Suspense fallback={null}>
      <Agentation />
    </Suspense>
  );
};
