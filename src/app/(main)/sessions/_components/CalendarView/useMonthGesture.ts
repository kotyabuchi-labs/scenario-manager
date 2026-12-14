import { useEffect, useEffectEvent, useRef } from 'react';
import { isNil } from 'ramda';

type MonthDelta = -1 | 1;

/** 指を横に動かした距離がこれ以上なら月を送る（px）。 */
const SWIPE_DISTANCE_PX = 48;
/** 縦の動きに対して横の動きがこの倍率を超えたときだけ、横のスワイプとみなす。 */
const SWIPE_DIRECTION_RATIO = 2;
/** 横ホイールの合計がこれ以上なら月を送る（px）。 */
const WHEEL_DISTANCE_PX = 60;
/** ホイールが止まったとみなす間隔（ms）。トラックパッドの慣性で何か月も進まないよう、止まるまで次の送りを受け付けない。 */
const WHEEL_IDLE_MS = 250;
/** 行単位のホイール（deltaMode=1）を px に直す係数。 */
const WHEEL_LINE_PX = 16;
const DOM_DELTA_LINE = 1;

/**
 * 横のスワイプと横ホイールで月を送る。返す ref を、カレンダーを包む要素に付ける。
 * 左へのスワイプ・右へのホイールで次の月、逆で前の月。縦のスクロールは妨げない。
 */
export const useMonthGesture = (onShift: (delta: MonthDelta) => void) => {
  const ref = useRef<HTMLDivElement>(null);
  const shift = useEffectEvent(onShift);

  useEffect(() => {
    const element = ref.current;
    if (isNil(element)) return;

    let wheelTotal = 0;
    let isWheelLocked = false;
    let wheelIdleTimer: ReturnType<typeof setTimeout> | undefined;
    let swipeStart: { pointerId: number; x: number; y: number } | null = null;

    const handleWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      // ブラウザの「戻る」ジェスチャーに渡さない。
      event.preventDefault();
      clearTimeout(wheelIdleTimer);
      wheelIdleTimer = setTimeout(() => {
        wheelTotal = 0;
        isWheelLocked = false;
      }, WHEEL_IDLE_MS);
      if (isWheelLocked) return;
      wheelTotal +=
        event.deltaMode === DOM_DELTA_LINE
          ? event.deltaX * WHEEL_LINE_PX
          : event.deltaX;
      if (Math.abs(wheelTotal) < WHEEL_DISTANCE_PX) return;
      isWheelLocked = true;
      shift(wheelTotal > 0 ? 1 : -1);
    };

    // マウスのドラッグは文字の選択に使うため、指とペンだけをスワイプとして扱う。
    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || !event.isPrimary) return;
      swipeStart = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (swipeStart?.pointerId !== event.pointerId) return;
      const dx = event.clientX - swipeStart.x;
      const dy = event.clientY - swipeStart.y;
      swipeStart = null;
      if (
        Math.abs(dx) < SWIPE_DISTANCE_PX ||
        Math.abs(dx) <= Math.abs(dy) * SWIPE_DIRECTION_RATIO
      ) {
        return;
      }
      shift(dx < 0 ? 1 : -1);
    };
    // 縦にスクロールし始めるとブラウザが pointercancel を送るので、スワイプをやめる。
    const handlePointerCancel = () => {
      swipeStart = null;
    };

    element.addEventListener('wheel', handleWheel, { passive: false });
    element.addEventListener('pointerdown', handlePointerDown);
    element.addEventListener('pointerup', handlePointerUp);
    element.addEventListener('pointercancel', handlePointerCancel);
    return () => {
      clearTimeout(wheelIdleTimer);
      element.removeEventListener('wheel', handleWheel);
      element.removeEventListener('pointerdown', handlePointerDown);
      element.removeEventListener('pointerup', handlePointerUp);
      element.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, []);

  return ref;
};
