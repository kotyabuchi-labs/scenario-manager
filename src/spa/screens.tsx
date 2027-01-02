import { lazyRouteComponent } from '@tanstack/react-router';

import type { ComponentType, PropsWithChildren } from 'react';

/** 画面のファイル。Next.js の page.tsx などと同じ働きをする（`.spa` は Next.js を外すときに取る）。 */
type PageModule = {
  default: ComponentType;
  /** 題名と説明。`<title>` と `<meta>` を返す */
  Metadata: ComponentType;
};
type LayoutModule = { default: ComponentType<PropsWithChildren> };
type ErrorModule = {
  default: ComponentType<{ error: unknown; retry: () => Promise<void> }>;
};

/** src/app から見たフォルダーごとの、画面を組み立てる部品 */
type ScreenFolder = {
  Page?: ComponentType;
  Layout?: ComponentType<PropsWithChildren>;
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

// React.lazy と違い、新しい版が出てプログラムの名前が変わっていたら、ページ全体を読み込み直す
const loadPage = (load: () => Promise<PageModule>) =>
  lazyRouteComponent(async () => {
    const { default: Page, Metadata } = await load();
    return {
      default: () => (
        <>
          <Metadata />
          <Page />
        </>
      ),
    };
  });

export const readScreenFolders = (): ReadonlyMap<string, ScreenFolder> => {
  const folders = new Map<string, ScreenFolder>();
  const add = (file: string, part: ScreenFolder) => {
    const folder = folderOf(file);
    folders.set(folder, { ...folders.get(folder), ...part });
  };
  for (const [file, load] of Object.entries(pages))
    add(file, { Page: loadPage(load) });
  for (const [file, load] of Object.entries(layouts))
    add(file, { Layout: lazyRouteComponent(load) });
  for (const [file, { default: Loading }] of Object.entries(loadings))
    add(file, { Loading });
  for (const [file, { default: ErrorPage }] of Object.entries(errors))
    add(file, { ErrorPage });
  return folders;
};

export type { ScreenFolder };
