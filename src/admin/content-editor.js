import { CONTENT_SECTIONS } from './content-sections.js';
import { confirmButton } from './confirm-button.js';
import { el } from './el.js';
import { createFields } from './fields.js';
import { formatWhen } from './format.js';
import { icon } from './icons.js';
import { rise } from './motion.js';
import { routeLink } from './route.js';
import { createSearchPreview } from './search-preview.js';
import { sectionPreviews } from './section-previews.js';
import { uploadPhoto } from './upload-photo.js';

/** Value of `edit` in the address while no section is open. */
export const EDIT_MENU = 'menu';

// What was typed but not saved, per section. Kept outside the editor, so it also survives signing in again.
const drafts = new Map();

/** Texts, prices and photos of the site. `call` runs an API call below /admin. */
export function createContentEditor({ call, showAlert }) {
  const menu = el(
    'nav',
    { class: 'edit-menu', 'aria-label': 'بخش‌های سایت' },
    CONTENT_SECTIONS.map(({ id }) =>
      el('span', { class: `section waiting is-${id}`, 'aria-hidden': 'true' }),
    ),
  );
  const page = el('section', { class: 'detail', 'aria-label': 'ویرایش', tabindex: '-1' });
  let stored = null; // answer of the server: { sections, changes }
  let open = null; // the section on the page
  let status = null;
  let form = null;
  let preview = null;
  let undo = null;

  const updatePreview = () => preview?.update({ ...stored.sections, [open.id]: open.value });

  const drawFields = createFields({
    onChange() {
      status.textContent = 'ذخیره نشده است.';
      updatePreview();
      const isNewDraft = !drafts.has(open.id);
      drafts.set(open.id, open.value);
      if (isNewDraft) {
        drawMenu();
        drawUndo();
      }
    },
    redraw: drawForm,
    upload,
  });

  /* ---------- drawing ---------- */

  function drawMenu() {
    const previews = sectionPreviews(stored.sections);
    menu.replaceChildren(
      ...CONTENT_SECTIONS.map(({ id, title, about, icon: name }) =>
        el(
          'a',
          {
            class: `section is-${id}`,
            href: routeLink({ edit: id }),
            'aria-current': id === open?.id && 'true',
          },
          icon(name),
          el('strong', {}, title),
          drafts.has(id) && el('span', { class: 'status' }, 'ذخیره نشده'),
          el('span', { class: 'about' }, about),
          el('span', { class: 'preview' }, previews[id]),
        ),
      ),
    );
  }

  function drawForm({ focusLast = false } = {}) {
    // A section that is a list has no key of its own, so it hangs below an empty one.
    const root = Array.isArray(open.value) ? { undefined: open.value } : open.value;
    form.replaceChildren(...drawFields(open.fields, root));
    if (focusLast)
      form.querySelector('ol > li:last-child :is(input:not([type]), textarea)')?.focus();
  }

  const placeholderHelp = () =>
    el(
      'p',
      { class: 'hint' },
      'نوشته‌های داخل آکولاد خودشان پر می‌شوند: {ضمانت}، {ساخت}، {قیمت اقتصادی}، {قیمت استاندارد}، {قیمت لوکس}، {شهر} و {برند}. عددشان را در بخش «قیمت و زمان» عوض کنید.',
    );

  /** The ways back, as soon as there is something to take back. */
  function drawUndo() {
    const { id } = open;
    undo.replaceChildren(
      ...[
        drafts.has(id) &&
          confirmButton('دور ریختن تغییرات ذخیره‌نشده', discard, 'مطمئنید؟ دوباره بزنید'),
        stored.changes[id] &&
          confirmButton('برگشتن به متن اولیهٔ سایت', reset, 'مطمئنید؟ دوباره بزنید'),
      ].filter(Boolean),
    );
  }

  function drawPage() {
    const { id, title, intro, hasPlaceholders, anchor } = open;
    const change = stored.changes[id];
    status = el('span', { role: 'status' }, drafts.has(id) ? 'ذخیره نشده است.' : '');
    form = el('div', { class: 'edit-fields' });
    preview = open.hasSearchPreview ? createSearchPreview() : null;
    undo = el('p', { class: 'edit-reset' });
    drawUndo();
    updatePreview();
    page.replaceChildren(
      el(
        'a',
        { class: 'back', href: routeLink({ edit: EDIT_MENU }) },
        icon('back'),
        'بازگشت به بخش‌ها',
      ),
      el('h1', {}, title),
      el(
        'p',
        { class: 'muted' },
        change
          ? `آخرین تغییر: ${change.updatedBy}، ${formatWhen(change.updatedAt, { withTime: true })}`
          : 'هنوز متن اولیهٔ سایت است.',
      ),
      ...[intro && el('p', {}, intro), hasPlaceholders && placeholderHelp()].filter(Boolean),
      el(
        'form',
        { class: 'edit-form', novalidate: true, onSubmit: save },
        form,
        preview?.view,
        el(
          'p',
          { class: 'save-bar' },
          el('button', { class: 'btn btn-gold', type: 'submit' }, 'ذخیره'),
          status,
          el('a', { href: `./${anchor}`, target: '_blank' }, 'دیدن در سایت'),
        ),
      ),
      undo,
    );
    drawForm();
  }

  function openSection(id) {
    const section = CONTENT_SECTIONS.find((entry) => entry.id === id);
    if (!section) {
      open = null;
      page.replaceChildren(
        el('p', { class: 'detail-empty' }, 'برای ویرایش، یک بخش سایت را از فهرست باز کنید.'),
      );
    } else {
      open = { ...section, value: drafts.get(id) ?? structuredClone(stored.sections[id]) };
      drawPage();
    }
    drawMenu();
  }

  /* ---------- actions ---------- */

  /** Shows each message at its field, or at the closest one around it. */
  function showErrors(details) {
    for (const place of form.querySelectorAll('.field-error')) place.textContent = '';
    for (const { field, message } of details) {
      const path = field.split('.');
      let place = null;
      while (!place && path.length) {
        place = form.querySelector(`[data-path="${CSS.escape(path.join('.'))}"] .field-error`);
        path.pop();
      }
      place ??= form.querySelector('.field-error');
      if (place && !place.textContent) place.textContent = message;
    }
    const first = [...form.querySelectorAll('.field-error')].find((place) => place.textContent);
    first?.closest('[data-path]').scrollIntoView({ block: 'center' });
    first?.closest('[data-path]').querySelector('input, textarea')?.focus({ preventScroll: true });
  }

  /** Runs an action that changes the open section; it cannot be pressed twice meanwhile. */
  async function change(method, data, message) {
    const { id } = open;
    page.inert = true;
    page.setAttribute('aria-busy', 'true');
    try {
      stored = (await call(method, `/content/${id}`, data)).data;
      drafts.delete(id);
      if (open?.id !== id) return;
      openSection(id);
      status.textContent = message;
    } catch (error) {
      if (open?.id !== id) return;
      status.textContent = error.message;
      showErrors(error.details ?? []);
    } finally {
      page.inert = false;
      page.removeAttribute('aria-busy');
    }
  }

  function save(event) {
    event.preventDefault();
    change('PUT', open.value, 'ذخیره شد و همین حالا در سایت است.');
  }
  const reset = () => change('DELETE', null, 'متن اولیه برگشت.');
  function discard() {
    drafts.delete(open.id);
    openSection(open.id);
  }

  /** Sends photos one by one; those that worked are kept when a later one fails. */
  async function upload(files) {
    const section = open;
    const ids = [];
    page.inert = true;
    try {
      for (const [i, file] of files.entries()) {
        status.textContent = `در حال فرستادن عکس ${i + 1} از ${files.length}…`;
        ids.push(await uploadPhoto(call, file));
      }
      status.textContent = '';
    } catch (error) {
      status.textContent = '';
      showAlert(error.message);
    } finally {
      page.inert = false;
    }
    return open === section ? ids : [];
  }

  addEventListener('beforeunload', warnBeforeLeaving);
  function warnBeforeLeaving(event) {
    if (drafts.size) event.preventDefault();
  }

  return {
    view: el(
      'main',
      {},
      el(
        'header',
        { class: 'page-head' },
        el('h1', {}, 'محتوای سایت'),
        el('p', { class: 'muted' }, 'یک بخش را باز کنید، تغییر بدهید و ذخیره کنید.'),
      ),
      menu,
      page,
    ),

    async show(id) {
      if (!stored) {
        try {
          stored = (await call('GET', '/content')).data;
        } catch (error) {
          // On phones, and without an open section, only one of the two is on the page.
          for (const place of [menu, page]) {
            place.replaceChildren(el('p', { class: 'detail-empty', role: 'alert' }, error.message));
          }
          return;
        }
      }
      if (open && open.id === id) return;
      openSection(id);
      [...page.children].slice(0, 6).forEach((part, i) => rise(part, i * 45));
      scrollTo(0, 0);
    },

    stop: () => removeEventListener('beforeunload', warnBeforeLeaving),
  };
}
