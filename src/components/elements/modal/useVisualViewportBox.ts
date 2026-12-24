import { useEffect, useState } from 'react';
import { isNil } from 'ramda';

import type { CSSProperties, RefObject } from 'react';

type VisualViewportBox = { top: number; height: number };

/** これより大きく見えている範囲が縮んだら、キーボードが開いたとみなす */
const MIN_KEYBOARD_HEIGHT = 120;
/** 先に縮めたあと、キーボードが開くのを待つ長さ。過ぎたら見えている範囲の大きさへ戻す */
const KEYBOARD_SETTLE_MS = 1000;
/** 前に開いたキーボードの高さ。ダイアログをまたいで使うため、タブの間だけ覚えておく */
const KEYBOARD_HEIGHT_KEY = 'visual-viewport:keyboard-height';

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

/** キーボードを開く要素（文字を入力できる欄）か */
const opensKeyboard = (element: EventTarget | null): boolean => {
  if (element instanceof HTMLTextAreaElement) return !element.readOnly;
  if (element instanceof HTMLInputElement) {
    return !element.readOnly && !NON_TEXT_INPUT_TYPES.has(element.type);
  }
  return element instanceof HTMLElement && element.isContentEditable;
};

const readKeyboardHeight = (): number | null => {
  const value = Number(sessionStorage.getItem(KEYBOARD_HEIGHT_KEY));
  return value > 0 ? value : null;
};

/**
 * 画面に見えている範囲（キーボードを除いた範囲）の位置と高さを、ダイアログの外枠に渡す CSS 変数で返す。
 *
 * iPhone の Safari はキーボードを開いても fixed の基準（レイアウトの範囲）を縮めないので、
 * そのままではダイアログの下側がキーボードに隠れ、フォーカスした欄まで中身がスクロールしない。
 * 見えている範囲が変わるたびに外枠をそこへ合わせ、フォーカス中の欄をダイアログの中で見える位置まで動かす。
 *
 * ブラウザは見えている範囲の変化を、キーボードが出きってから知らせる。それを待つと後から追いかけて縮むので、
 * 一度開いたキーボードの高さを覚えておき、次からは入力欄を押した瞬間にその高さへ縮め、閉じるときも先に戻し始める。
 */
export const useVisualViewportBox = (
  enabled: boolean,
  contentRef: RefObject<HTMLElement | null>,
): CSSProperties | undefined => {
  const [box, setBox] = useState<VisualViewportBox | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!enabled || isNil(viewport)) return;

    let frame = 0;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    // キーボードが閉じているときの見えている範囲の高さ
    let closedHeight = viewport.height;
    const isKeyboardOpen = () =>
      closedHeight - viewport.height > MIN_KEYBOARD_HEIGHT;
    const revealFocused = () => {
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        contentRef.current?.contains(active)
      ) {
        active.scrollIntoView({ block: 'nearest' });
      }
    };
    // 先に動かした高さ。キーボードが開ききる（閉じきる）まで、途中のスクロールなどで元の大きさへ戻さない
    let pending: { height: number; opening: boolean } | null = null;
    const update = () => {
      const { offsetTop: top } = viewport;
      const isSettled = isNil(pending) || pending.opening === isKeyboardOpen();
      if (!isSettled && !isNil(pending)) {
        const { height } = pending;
        setBox((prev) =>
          prev?.top === top && prev.height === height ? prev : { top, height },
        );
        return;
      }
      pending = null;
      clearTimeout(settleTimer);
      const { height } = viewport;
      if (isKeyboardOpen()) {
        sessionStorage.setItem(
          KEYBOARD_HEIGHT_KEY,
          String(closedHeight - height),
        );
      } else if (!opensKeyboard(document.activeElement)) {
        closedHeight = height;
      }
      // 位置も高さも変わらないスクロールでは描画し直さない
      setBox((prev) =>
        prev?.top === top && prev.height === height ? prev : { top, height },
      );
      // 外枠の大きさが変わってから、フォーカス中の欄を見える位置へ動かす
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(revealFocused);
    };
    // 先に動かしたあと、キーボードが動かないまま時間が過ぎたら、見えている範囲の大きさへ戻す
    // （外付けのキーボードで画面のキーボードが出ないときなど）
    const settle = () => {
      pending = null;
      update();
    };
    const moveAhead = (height: number, opening: boolean) => {
      pending = { height, opening };
      setBox({ top: viewport.offsetTop, height });
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, KEYBOARD_SETTLE_MS);
    };
    // 外枠はなめらかに縮むので、縮み終わった大きさでもう一度動かす。
    // 開いた直後は中身がまだ描画されていないことがあるので、外枠を決め打ちせず document で受ける
    const handleTransitionEnd = (event: TransitionEvent) => {
      if (
        event.propertyName === 'height' &&
        event.target === contentRef.current?.parentElement
      ) {
        revealFocused();
      }
    };

    // 押す操作の直後のフォーカスだけを見る。開いたときの自動のフォーカスなど、操作によらないフォーカスではキーボードが出ない。
    // 欄の外枠やラベルを押して欄にフォーカスが移ることもあるので、押した要素までは問わない。
    // 押す操作によるフォーカスは click より前に起きるので、click で押す操作の終わりとする
    let isPressing = false;
    const handlePointerDown = () => {
      isPressing = true;
    };
    const handleClick = () => {
      isPressing = false;
    };
    // 入力欄を押した瞬間に、覚えているキーボードの高さへ縮め始める
    const handleFocusIn = (event: FocusEvent) => {
      const keyboardHeight = readKeyboardHeight();
      const isPressed = isPressing;
      isPressing = false;
      if (
        isNil(keyboardHeight) ||
        !isPressed ||
        isKeyboardOpen() ||
        !opensKeyboard(event.target) ||
        !contentRef.current?.contains(event.target as Node)
      ) {
        return;
      }
      moveAhead(closedHeight - keyboardHeight, true);
    };
    // 入力欄から文字を入力しない要素へ移ったら、キーボードが閉じきるのを待たずに戻し始める
    const handleFocusOut = (event: FocusEvent) => {
      if (!opensKeyboard(event.target) || opensKeyboard(event.relatedTarget)) {
        return;
      }
      if (!isKeyboardOpen() && isNil(pending)) return;
      moveAhead(closedHeight, false);
    };

    update();
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    document.addEventListener('transitionend', handleTransitionEnd);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settleTimer);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      document.removeEventListener('transitionend', handleTransitionEnd);
    };
  }, [enabled, contentRef]);

  if (!enabled || isNil(box)) return undefined;
  return {
    '--visual-viewport-top': `${box.top}px`,
    '--visual-viewport-height': `${box.height}px`,
  } as CSSProperties;
};
