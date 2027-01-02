import { lazyRouteComponent } from '@tanstack/react-router';

import { PageFrame } from './PageFrame';

import type { ComponentType, PropsWithChildren, ReactNode } from 'react';
import type { ScreenQuery } from '@/lib/api/screenQuery';

/** URL の動的な部分と、絞り込みの条件。`[id]` の画面は `ScreenInput<'id'>` と書く */
type ScreenInput<Name extends string = string> = {
  params: Readonly<Record<Name, string>>;
  searchParams: URLSearchParams;
};
type Preparation = {
  /** 画面を出す前に始める読み取り。中で useSuspenseQuery に渡すものを、ここにも並べる */
  queries?: (input: ScreenInput) => readonly ScreenQuery[];
  /** 一覧のように画面を出してから読む API の URL。URL を直接開いたときだけ、画面を出す前に読み始める */
  initialUrls?: (input: ScreenInput) => readonly string[];
};

/** 画面のファイル。Next.js の page.tsx などと同じ働きをする（`.spa` は Next.js を外すときに取る）。 */
type PageModule = Preparation & {
  default: ComponentType<ScreenInput>;
  /** 題名と説明。`<title>` と `<meta>` を返す */
  Metadata: ComponentType<ScreenInput>;
};
type LayoutModule = Preparation & {
  default: (props: PropsWithChildren) => ReactNode;
};
type ErrorModule = {
  default: ComponentType<{ error: unknown; retry: () => Promise<void> }>;
};

/** 開くときに読み込むファイルの部品と、その準備 */
type PreparedPart = {
  /** プログラムを読み込む。失敗は Component が投げる */
  loadComponent: () => Promise<void>;
  loadQueries: (input: ScreenInput) => Promise<readonly ScreenQuery[]>;
  loadInitialUrls: (input: ScreenInput) => Promise<readonly string[]>;
};
type ScreenPart<Props> = PreparedPart & { Component: ComponentType<Props> };

/** src/app から見たフォルダーごとの、画面を組み立てる部品 */
type ScreenFolder = {
  page?: ScreenPart<object>;
  layout?: ScreenPart<PropsWithChildren>;
  Loading?: ComponentType;
  ErrorPage?: ErrorModule['default'];
};

const pages = import.meta.glob<PageModule>('../app/**/page.spa.tsx');
const layouts = import.meta.glob<LayoutModule>('../app/**/layout.spa.tsx');
// 読み込み中と失敗の表示は、通信が遅い・できないときにも出せるよう、先に読み込んでおく
const loadings = import.meta.glob<{ default: ComponentType }>(
  '../app/**/loading.spa.tsx',
  { eager: true },
);
const errors = import.meta.glob<ErrorModule>('../app/**/error.spa.tsx', {
  eager: true,
});

const folderOf = (file: string) => file.split('/').slice(2, -1).join('/');

const createPart = <Module extends Preparation, Props extends object>(
  load: () => Promise<Module>,
  toComponent: (module: Module) => (props: Props) => ReactNode,
): ScreenPart<Props> => {
  // React.lazy と違い、新しい版が出てプログラムの名前が変わっていたら、ページ全体を読み込み直す
  const Component = lazyRouteComponent(async () => ({
    default: toComponent(await load()),
  }));
  return {
    Component,
    loadComponent: async () => {
      await Component.preload?.();
    },
    loadQueries: async (input) => (await load()).queries?.(input) ?? [],
    loadInitialUrls: async (input) => (await load()).initialUrls?.(input) ?? [],
  };
};

export const createPagePart = (load: () => Promise<PageModule>) =>
  createPart(load, ({ default: Page, Metadata }) => () => (
    <PageFrame Metadata={Metadata} Page={Page} />
  ));

export const createLayoutPart = (load: () => Promise<LayoutModule>) =>
  createPart(load, ({ default: Layout }) => Layout);

export const readScreenFolders = (): ReadonlyMap<string, ScreenFolder> => {
  const folders = new Map<string, ScreenFolder>();
  const add = (file: string, part: ScreenFolder) => {
    const folder = folderOf(file);
    folders.set(folder, { ...folders.get(folder), ...part });
  };
  for (const [file, load] of Object.entries(pages))
    add(file, { page: createPagePart(load) });
  for (const [file, load] of Object.entries(layouts))
    add(file, { layout: createLayoutPart(load) });
  for (const [file, { default: Loading }] of Object.entries(loadings))
    add(file, { Loading });
  for (const [file, { default: ErrorPage }] of Object.entries(errors))
    add(file, { ErrorPage });
  return folders;
};

export type { PageModule, PreparedPart, ScreenFolder, ScreenInput, ScreenPart };
