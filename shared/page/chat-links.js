import { escapeHtml } from '../escape-html.js';

/** One-colour marks of the messengers, drawn on a 24 x 24 grid. */
const MARKS = {
  telegram:
    '<path fill="currentColor" d="M21.9 4.3 18.7 19.4c-.2 1.1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.4-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.2 13.1l-4.8-1.5c-1-.3-1.1-1 .2-1.5L20.5 2.8c.9-.3 1.7.2 1.4 1.5z"/>',
  bale: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3.5 4v8.3a8.5 8.5 0 1 0 4-7.2zM8.3 12.2l2.9 2.9 5-5.4"/>',
};

export const chatMark = (platform) =>
  `<svg class="chat-mark" viewBox="0 0 24 24" aria-hidden="true">${MARKS[platform]}</svg>`;

/** A link to one bot; `text` stands before the name of the messenger. */
export const chatLink = ({ platform, label, url }, text, className) =>
  `<a${className ? ` class="${className}"` : ''} href="${escapeHtml(url)}" target="_blank" rel="noopener">${chatMark(platform)}<span>${escapeHtml(text)} ${escapeHtml(label)}</span></a>`;
