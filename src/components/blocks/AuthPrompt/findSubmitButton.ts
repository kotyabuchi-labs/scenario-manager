/**
 * 入力欄で Enter を押して送信したときに、その欄のフォームを送信するボタンを返す。
 * ダイアログの下部のように、フォームの外に置いて form 属性で結んだボタンも見つける。欄でなければ null。
 */
export const findSubmitButton = (field: Element | null) => {
  if (!(field instanceof HTMLInputElement) || field.form === null) return null;
  return (
    [...field.form.elements].find(
      (element): element is HTMLButtonElement =>
        element instanceof HTMLButtonElement && element.type === 'submit',
    ) ?? null
  );
};
