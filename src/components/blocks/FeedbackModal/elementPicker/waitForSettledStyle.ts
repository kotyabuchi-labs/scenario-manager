/** 変わり終わるのを待つ上限（ミリ秒） */
const SETTLE_TIMEOUT = 1000;

const waitForNextFrame = () =>
  new Promise((resolve) => requestAnimationFrame(resolve));

const settle = async (element: Element) => {
  // ダイアログが重なってホバーが外れるのは、次に画面が描かれるとき。色はそのあとに変わり始める
  await waitForNextFrame();
  await waitForNextFrame();
  // 読み込み中の印のように終わらない動きは待たない
  const transitions = element
    .getAnimations({ subtree: true })
    .filter((animation) => animation instanceof CSSTransition);
  await Promise.allSettled(transitions.map(({ finished }) => finished));
};

/** 選んだ直後の、ホバーの色などが変わる途中を写さないよう、見た目が落ち着くのを待つ。 */
export const waitForSettledStyle = (element: Element) =>
  Promise.race([
    settle(element),
    new Promise<void>((resolve) => {
      setTimeout(resolve, SETTLE_TIMEOUT);
    }),
  ]);
