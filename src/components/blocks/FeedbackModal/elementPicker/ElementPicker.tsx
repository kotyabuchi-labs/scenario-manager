'use client';

import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { equals, isNil } from 'ramda';

import {
  type DescribedElement,
  describeElement,
  findPickTarget,
  measureElement,
} from './describeElement';
import { ElementHighlight, type Highlight } from './ElementHighlight';
import { findElementAt } from './findElementAt';
import { PickerGuide } from './PickerGuide';
import * as styles from './styles';

type Tap = { pointerId: number; x: number; y: number };

/** 指がこれより動いたら、タップではなくスクロールとみなす（px） */
const TAP_MOVE_LIMIT = 10;

/** 選んでいる間、画面に届かせない操作 */
const BLOCKED_EVENTS = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'click',
  'dblclick',
  'auxclick',
  'contextmenu',
  'dragstart',
  'submit',
  'beforeinput',
] as const;

/** 要素に移っていても、画面を動かすのに使うキー */
const SCROLL_KEYS = [
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
];

type ElementPickerProps = {
  onPick: (picked: DescribedElement) => void;
  onCancel: () => void;
  /** 選ぶ操作が始まったときに、フォーカスを移すボタン */
  cancelButtonRef: RefObject<HTMLButtonElement | null>;
};

/** 画面の要素を1つ選んでもらう。選んでいる間は、画面のボタンやリンクを動かさない。 */
export const ElementPicker = ({
  onPick,
  onCancel,
  cancelButtonRef,
}: ElementPickerProps) => {
  // 案内と枠の入れ物。この中の操作は止めない
  const [layer, setLayer] = useState<HTMLElement | null>(null);
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const tapRef = useRef<Tap | null>(null);
  const isTouchRef = useRef(false);
  const pressedKeyRef = useRef<string | null>(null);

  const isInLayer = (target: EventTarget | null) =>
    target instanceof Node && layer?.contains(target) === true;

  const pickElement = (element: Element) =>
    onPick({ element, description: describeElement(element) });

  const highlightElement = (element: Element | null, shouldConfirm: boolean) =>
    setHighlight((current) => {
      if (isNil(element)) return null;
      if (
        current?.element === element &&
        current.shouldConfirm === shouldConfirm
      ) {
        return current;
      }
      return { element, description: describeElement(element), shouldConfirm };
    });

  const handlePointerMove = useEffectEvent((event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    highlightElement(
      isInLayer(event.target)
        ? null
        : findElementAt(event.clientX, event.clientY),
      false,
    );
  });

  const handleFocus = useEffectEvent((event: FocusEvent) => {
    if (isInLayer(event.target)) {
      // 指で選んだ要素は、案内のボタンに移っても残す
      setHighlight((current) => (current?.shouldConfirm ? current : null));
      return;
    }
    if (event.target instanceof Element) {
      highlightElement(findPickTarget(event.target), false);
    }
  });

  const handleBlockedEvent = useEffectEvent((event: Event) => {
    if (isInLayer(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();

    if (event instanceof PointerEvent && event.type === 'pointerdown') {
      isTouchRef.current = event.pointerType === 'touch';
      tapRef.current = isTouchRef.current
        ? { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
        : null;
      return;
    }

    if (event instanceof PointerEvent && event.type === 'pointerup') {
      const tap = tapRef.current;
      tapRef.current = null;
      if (
        tap?.pointerId !== event.pointerId ||
        Math.hypot(event.clientX - tap.x, event.clientY - tap.y) >
          TAP_MOVE_LIMIT
      ) {
        return;
      }
      const element = findElementAt(event.clientX, event.clientY);
      if (!isNil(element)) highlightElement(element, true);
      return;
    }

    if (event instanceof MouseEvent && event.type === 'click') {
      // 指のタップは pointerup で扱う。pointerdown を止めると detail が 0 になるので、先に分ける
      if (isTouchRef.current) {
        isTouchRef.current = false;
        return;
      }
      // 読み上げソフトなどの操作では、位置の無い click だけが届く
      if (event.detail === 0 && event.target instanceof Element) {
        pickElement(findPickTarget(event.target));
        return;
      }
      const element = findElementAt(event.clientX, event.clientY);
      if (!isNil(element)) pickElement(element);
    }
  });

  const handlePointerCancel = useEffectEvent(() => {
    isTouchRef.current = false;
    tapRef.current = null;
  });

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Tab') return;
    const isEscape = event.key === 'Escape';
    if (!isEscape && isInLayer(event.target)) {
      // 始めるときの Enter を押し続けても、案内のボタンを押したことにしない
      if (event.repeat) event.preventDefault();
      return;
    }

    // 画面側のショートカットは動かさない
    event.stopImmediatePropagation();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { activeElement } = document;
    if (
      /^F\d+$/.test(event.key) ||
      (SCROLL_KEYS.includes(event.key) &&
        !activeElement?.matches('input, textarea, select'))
    ) {
      return;
    }
    event.preventDefault();

    // 押し続けたキーを、戻ったダイアログに届けないよう、離したときに決める
    if (event.type === 'keydown') {
      if (!event.repeat) pressedKeyRef.current = event.key;
      return;
    }
    const isPressed = pressedKeyRef.current === event.key;
    pressedKeyRef.current = null;
    if (!isPressed) return;
    if (isEscape) {
      onCancel();
    } else if (
      event.key === 'Enter' &&
      !isNil(activeElement) &&
      activeElement !== document.body
    ) {
      pickElement(findPickTarget(activeElement));
    }
  });

  // 枠を要素に付いていかせる。要素が画面から消えたら、枠も消す
  const handleFrame = useEffectEvent(() =>
    setHighlight((current) => {
      if (isNil(current) || !current.element.isConnected) return null;
      const description = {
        ...current.description,
        ...measureElement(current.element),
      };
      return equals(description, current.description)
        ? current
        : { ...current, description };
    }),
  );

  const handleConfirm = () => {
    if (isNil(highlight)) return;
    // 読み込みが終わるなどして、枠を付けた要素が画面から消えていることがある
    if (highlight.element.isConnected) onPick(highlight);
    else setHighlight(null);
  };

  useEffect(() => {
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };

    for (const type of BLOCKED_EVENTS) {
      window.addEventListener(type, handleBlockedEvent, options);
    }
    window.addEventListener('pointermove', handlePointerMove, options);
    window.addEventListener('pointercancel', handlePointerCancel, options);
    window.addEventListener('focusin', handleFocus, options);
    window.addEventListener('keydown', handleKey, options);
    window.addEventListener('keyup', handleKey, options);
    document.documentElement.dataset.elementPicking = '';

    return () => {
      controller.abort();
      delete document.documentElement.dataset.elementPicking;
    };
  }, []);

  const hasHighlight = !isNil(highlight);

  useEffect(() => {
    if (!hasHighlight) return;
    // 画像の読み込みなどで画面がずれたときは何も通知されないので、枠がある間は毎回測る
    let frame = 0;
    const follow = () => {
      handleFrame();
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [hasHighlight]);

  useEffect(() => {
    // 案内の次の Tab で画面の先頭の要素に移れるよう、body の先頭に置く
    const container = document.createElement('div');
    container.dataset.elementPicker = '';
    document.body.insertBefore(container, document.body.firstChild);
    setLayer(container);
    return () => {
      container.remove();
    };
  }, []);

  if (isNil(layer)) return null;

  return createPortal(
    <>
      <div className={styles.screenFrame} aria-hidden />
      {isNil(highlight) ? null : <ElementHighlight highlight={highlight} />}
      <PickerGuide
        candidate={highlight?.shouldConfirm ? highlight.description : null}
        onConfirm={handleConfirm}
        onCancel={onCancel}
        cancelButtonRef={cancelButtonRef}
      />
    </>,
    layer,
  );
};
