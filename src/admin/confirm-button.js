import { el } from './el.js';

/** A button that has to be pressed twice; looking elsewhere in between takes the first press back. */
export function confirmButton(label, action, question = 'برای حذف دوباره بزنید') {
  let isSure = false;
  return el(
    'button',
    {
      type: 'button',
      class: 'link',
      onClick({ currentTarget }) {
        if (isSure) {
          action();
          return;
        }
        isSure = true;
        currentTarget.textContent = question;
      },
      onBlur({ currentTarget }) {
        isSure = false;
        currentTarget.textContent = label;
      },
    },
    label,
  );
}
