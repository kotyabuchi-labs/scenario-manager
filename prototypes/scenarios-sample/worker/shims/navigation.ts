/** redirect() が投げる合図。index.ts が受け取って、移り先を画面に返す */
export class RedirectSignal extends Error {
  constructor(readonly href: string) {
    super(`redirect: ${href}`);
  }
}
export const redirect = (href: string): never => {
  throw new RedirectSignal(href);
};
export const unstable_rethrow = (error: unknown) => {
  if (error instanceof RedirectSignal) throw error;
};
