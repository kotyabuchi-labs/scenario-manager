/** 画面（page.spa.tsx）が受け取る、URL の動的な部分と絞り込みの条件。`[id]` の画面は `ScreenInput<'id'>` と書く */
export type ScreenInput<Name extends string = string> = {
  params: Readonly<Record<Name, string>>;
  searchParams: URLSearchParams;
};
