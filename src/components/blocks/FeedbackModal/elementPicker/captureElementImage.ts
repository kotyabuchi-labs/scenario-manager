import { isInsideUserValue } from './describeElement';

import { encodeWithin } from '@/lib/image';
import { getAppLogger } from '@/lib/logger';
import { FEEDBACK_ELEMENT_IMAGE_MAX_SIZE } from '@/lib/storage/feedbackImageRules';

const logger = getAppLogger(['app', 'feedback']);

/** 要素の、いまの見た目を画像のファイルにする。作れなければ null。 */
export const captureElementImage = async (
  element: Element,
): Promise<File | null> => {
  const { width, height } = element.getBoundingClientRect();
  if (width === 0 || height === 0 || isInsideUserValue(element)) return null;

  try {
    // 描くライブラリは、要素を選んだ人だけが読み込む
    const { drawElement } = await import('./drawElement');
    return await encodeWithin(
      await drawElement(element, { width, height }),
      'element',
      FEEDBACK_ELEMENT_IMAGE_MAX_SIZE,
    );
  } catch (error) {
    logger.warn`選んだ要素の見た目を画像にできませんでした: ${error}`;
    return null;
  }
};
