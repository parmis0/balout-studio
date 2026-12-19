import { formatNumber } from '../../shared/format.js';
import { toLatinDigits } from '../../shared/phone.js';
import { photoUrl } from '../lib/assets.js';
import { confirmButton } from './confirm-button.js';
import { el } from './el.js';
import { PHOTO_TYPES } from './upload-photo.js';

const DAYS = {
  Sat: 'شنبه',
  Sun: 'یکشنبه',
  Mon: 'دوشنبه',
  Tue: 'سه‌شنبه',
  Wed: 'چهارشنبه',
  Thu: 'پنجشنبه',
  Fri: 'جمعه',
};
const toNumber = (text) => (text.trim() === '' ? null : Number(toLatinDigits(text)));
const showNumber = (value) =>
  value == null ? '' : value.toLocaleString('fa-IR', { useGrouping: false });
const join = (...path) => path.filter((part) => part != null && part !== '').join('.');

/**
 * Draws a form for a value and writes what is typed straight into that value.
 * `onChange` is called after every change, `redraw` when a list got longer, shorter or another order.
 * `upload(files)` returns the ids of the stored photos.
 */
export function createFields({ onChange, redraw, upload }) {
  /** A label, its input and the place for a message of the server; `data-path` finds it again. */
  const row = (field, path, input, ...more) =>
    el(
      'div',
      { class: `field is-${field.type}`, 'data-path': path },
      el('label', {}, field.label, input),
      ...more,
      field.hint && el('small', { class: 'hint' }, field.hint),
      el('small', { class: 'field-error', role: 'alert' }),
    );

  const draw = {
    text(field, parent, path) {
      const input = el('input', {
        value: parent[field.key],
        dir: field.dir,
        onInput() {
          parent[field.key] = input.value;
          onChange();
        },
      });
      return row(field, path, input);
    },

    area(field, parent, path) {
      const input = el('textarea', {
        rows: '3',
        value: parent[field.key],
        onInput() {
          parent[field.key] = input.value;
          onChange();
        },
      });
      return row(field, path, input);
    },

    number(field, parent, path) {
      const input = el('input', {
        inputmode: 'numeric',
        autocomplete: 'off',
        value: showNumber(parent[field.key]),
        onInput() {
          parent[field.key] = toNumber(input.value);
          onChange();
        },
      });
      return row(
        field,
        path,
        el('span', { class: 'with-unit' }, input, el('span', {}, field.unit)),
      );
    },

    days(field, parent, path) {
      const days = Object.entries(DAYS).map(([day, name]) => {
        const input = el('input', {
          type: 'checkbox',
          checked: parent[field.key].includes(day),
          onChange() {
            const others = parent[field.key].filter((other) => other !== day);
            parent[field.key] = input.checked ? [...others, day] : others;
            onChange();
          },
        });
        return el('label', {}, input, name);
      });
      return el(
        'fieldset',
        { class: 'field is-days', 'data-path': path },
        el('legend', {}, field.label),
        days,
        el('small', { class: 'field-error', role: 'alert' }),
      );
    },

    photo(field, parent, path) {
      const picker = filePicker(async (files) => {
        const [image] = await upload(files);
        if (!image) return;
        parent[field.key] = image;
        onChange();
        redraw();
      });
      return el(
        'div',
        { class: 'field is-photo', 'data-path': path },
        el('img', { src: photoUrl(parent[field.key], 'small'), alt: '', loading: 'lazy' }),
        el('label', { class: 'file' }, 'عوض کردن عکس', picker),
        el('small', { class: 'field-error', role: 'alert' }),
      );
    },

    group: (field, parent, path) => drawAll(field.fields, parent[field.key], path),

    list(field, parent, path) {
      const items = parent[field.key];
      const isFull = items.length >= field.max;
      return el(
        'section',
        { class: 'field-list', 'data-path': path },
        field.label && el('h2', {}, field.label),
        el('small', { class: 'field-error', role: 'alert' }),
        el(
          'ol',
          {},
          items.map((item, i) => listItem(field, items, i, join(path, i))),
        ),
        field.canChange && !isFull && addControl(field, items),
      );
    },
  };

  function filePicker(onFiles, { multiple = false } = {}) {
    const input = el('input', {
      type: 'file',
      accept: PHOTO_TYPES.join(','),
      multiple,
      onChange() {
        const files = [...input.files];
        input.value = '';
        if (files.length) onFiles(files);
      },
    });
    return input;
  }

  function addControl(field, items) {
    const add = (added) => {
      items.push(...added);
      onChange();
      redraw({ focusLast: true });
    };
    if (!field.addsPhotos) {
      return el(
        'button',
        { type: 'button', class: 'btn btn-line', onClick: () => add([field.create()]) },
        field.addLabel,
      );
    }
    const picker = filePicker(
      async (files) => {
        const ids = await upload(files.slice(0, field.max - items.length));
        if (ids.length) add(ids.map((image) => ({ image, caption: '' })));
      },
      { multiple: true },
    );
    return el('label', { class: 'btn btn-line file' }, field.addLabel, picker);
  }

  function listItem(field, items, index, path) {
    const item = items[index];
    const move = (by) => {
      items.splice(index + by, 0, ...items.splice(index, 1));
      onChange();
      redraw();
    };
    const moveButton = (label, by) =>
      el(
        'button',
        {
          type: 'button',
          class: 'link',
          disabled: !items[index + by],
          onClick: () => move(by),
        },
        label,
      );
    return el(
      'li',
      {},
      el(
        'header',
        {},
        el('h3', {}, `${formatNumber(index + 1)}. ${field.itemTitle(item, index)}`),
        field.canChange &&
          el(
            'p',
            {},
            moveButton('بالاتر', -1),
            moveButton('پایین‌تر', 1),
            confirmButton('حذف', () => {
              items.splice(index, 1);
              onChange();
              redraw();
            }),
          ),
      ),
      drawAll(
        field.fields.filter(({ isHidden }) => !isHidden?.(item, index)),
        item,
        path,
      ),
    );
  }

  const drawAll = (fields, parent, path = '') =>
    fields.map((field) => draw[field.type](field, parent, join(path, field.key))).flat();

  return drawAll;
}
