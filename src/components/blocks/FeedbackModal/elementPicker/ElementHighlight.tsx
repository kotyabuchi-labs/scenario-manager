import * as styles from './styles';

import { FeedbackElementKinds } from '@/lib/feedbackElement';

import type { CSSProperties } from 'react';
import type { DescribedElement } from './describeElement';

/** 札を枠の上に置くのに要る高さ（px）。これより上に寄った要素では、枠の内側に置く */
const TAG_SPACE = 40;

/** 札の幅の上限（px。styles.ts の highlightTag の maxW）。枠の右端がこれより左なら、札を左にそろえる */
const TAG_MAX_WIDTH = 240;

/** 枠を付けている要素 */
export type Highlight = DescribedElement & {
  /** 指で選んだときは、「この要素を選ぶ」を押すまで決めない */
  shouldConfirm: boolean;
};

type ElementHighlightProps = { highlight: Highlight };

/** 選ぼうとしている要素を囲む枠と、文言か種類の札 */
export const ElementHighlight = ({ highlight }: ElementHighlightProps) => {
  const { element, description, shouldConfirm } = highlight;
  const { x, y, width, height } = element.getBoundingClientRect();

  return (
    <div
      aria-hidden
      data-testid="element-highlight"
      className={styles.highlight}
      // biome-ignore lint/plugin: 選んでいる要素の位置と大きさを、実行時に CSS 変数で渡す
      style={
        {
          '--element-x': `${x}px`,
          '--element-y': `${y}px`,
          '--element-width': `${width}px`,
          '--element-height': `${height}px`,
          '--element-radius': getComputedStyle(element).borderRadius,
        } as CSSProperties
      }
    >
      {/* 指で選ぶときは、案内に文言と種類を出す */}
      {shouldConfirm ? null : (
        <span
          className={styles.highlightTag({
            isInside: y < TAG_SPACE,
            isAtLeft: x + width < TAG_MAX_WIDTH,
          })}
        >
          {description.label ?? FeedbackElementKinds[description.kind].label}
        </span>
      )}
    </div>
  );
};
