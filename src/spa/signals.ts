/** 画面の中で notFound()・redirect() を呼んだ印。描くのを止め、受け持つ部品（NotFoundBoundary・RedirectBoundary）まで届ける。 */
export class NotFoundSignal extends Error {
  constructor() {
    super('見つからない画面に替えます');
  }
}

export class RedirectSignal extends Error {
  constructor(readonly href: string) {
    super(`${href} へ移ります`);
  }
}
