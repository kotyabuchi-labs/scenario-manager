import { onTestFinished } from 'vitest';

/**
 * ブラウザーと同じく、押せなくなった（disabled の）ボタンからフォーカスを外す。
 * jsdom は外さないので、フォーカスの戻り先を確かめる test の始めに呼ぶ。
 */
export const blurDisabledElements = () => {
  const observer = new MutationObserver(() => {
    const focused = document.activeElement;
    if (!(focused instanceof HTMLButtonElement) || !focused.disabled) return;
    // jsdom の blur() は disabled の要素には効かない
    focused.disabled = false;
    focused.blur();
    focused.disabled = true;
  });
  observer.observe(document, { attributeFilter: ['disabled'], subtree: true });
  onTestFinished(() => observer.disconnect());
};
