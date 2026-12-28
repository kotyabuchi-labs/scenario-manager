import { fireEvent } from '@testing-library/react';

/**
 * 入力欄で Enter を押して送信する。
 * 送信のボタンがフォームの外にあると、user-event の Enter では送信されないので、欄にいるまま送信だけを起こす。
 */
export const submitFromField = (field: HTMLElement) => {
  field.focus();
  const form = field.closest('form');
  if (form === null) throw new Error('欄がフォームに入っていません');
  fireEvent.submit(form);
};
