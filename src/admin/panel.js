import { SITE } from '../content.js';
import { callApi } from '../lib/api.js';
import { createAccountPage } from './account.js';
import { createBotsPage } from './bots.js';
import { createContentEditor, EDIT_MENU } from './content-editor.js';
import { el } from './el.js';
import { createLeads } from './leads.js';
import { readRoute, routeLink } from './route.js';

const REFRESH_EVERY = 60_000;

/** Frame of the panel: requests, the content editor, the bots or the account page. `onSignedOut` is called when the session has ended. */
export function createPanel({ username, onSignedOut }) {
  const stopped = new AbortController();

  const alert = el('p', { class: 'alert', role: 'alert', hidden: true });
  function showAlert(text) {
    alert.textContent = text;
    alert.hidden = !text;
  }

  /** Runs a call; a session that has ended leads back to the sign-in form. */
  async function call(method, path, data) {
    try {
      const answer = await callApi(method, `/admin${path}`, data);
      showAlert('');
      return answer;
    } catch (error) {
      if (error.code === 'signed_out') onSignedOut();
      throw error;
    }
  }

  const setTitle = (title) => {
    document.title = `${title} | ${SITE.brand}`;
  };
  const leads = createLeads({ call, showAlert, setTitle });
  const editor = createContentEditor({ call, showAlert });
  const bots = createBotsPage({ call, showAlert });
  const account = createAccountPage({ call, showAlert, username, onSignedOut });

  async function signOut() {
    try {
      await call('DELETE', '/session');
      onSignedOut();
    } catch (error) {
      showAlert(error.message);
    }
  }

  const leadsLink = el('a', {}, 'درخواست‌ها');
  const editLink = el('a', {}, 'محتوای سایت');
  const botsLink = el('a', {}, 'ربات‌ها');
  const accountLink = el('a', {}, 'حساب');
  const place = el('div');
  const view = el(
    'div',
    { class: 'admin' },
    el(
      'header',
      { class: 'bar' },
      el('a', { class: 'bar-brand', href: './', target: '_blank' }, SITE.brand),
      el(
        'nav',
        { class: 'bar-nav', 'aria-label': 'پنل' },
        leadsLink,
        editLink,
        botsLink,
        accountLink,
      ),
      el(
        'p',
        { class: 'bar-user' },
        el('bdi', {}, username),
        el('button', { type: 'button', class: 'link', onClick: signOut }, 'خروج'),
      ),
    ),
    alert,
    place,
  );

  function followRoute() {
    const route = readRoute();
    const isAccount = Boolean(route.account);
    const isBots = !isAccount && Boolean(route.bots);
    const isEditing = !isAccount && !isBots && Boolean(route.edit);
    const current = isAccount ? account : isBots ? bots : isEditing ? editor : leads;
    if (place.firstChild !== current.view) place.replaceChildren(current.view);

    leadsLink.href = routeLink({ edit: '', account: '', bots: '' });
    editLink.href = routeLink({ edit: EDIT_MENU, account: '', bots: '' });
    botsLink.href = routeLink({ edit: '', account: '', bots: '1' });
    accountLink.href = routeLink({ edit: '', account: '1', bots: '' });
    leadsLink.toggleAttribute('data-current', current === leads);
    editLink.toggleAttribute('data-current', isEditing);
    botsLink.toggleAttribute('data-current', isBots);
    accountLink.toggleAttribute('data-current', isAccount);
    // Phones show the list or what was opened from it.
    view.classList.toggle('has-open', isEditing ? route.edit !== EDIT_MENU : Boolean(route.lead));

    if (!isBots) bots.stop();
    if (isAccount) {
      setTitle('حساب');
      account.show();
    } else if (isBots) {
      setTitle('ربات‌ها');
      bots.show();
    } else if (isEditing) {
      setTitle('محتوای سایت');
      editor.show(route.edit);
    } else {
      leads.show(route);
    }
  }

  const refresh = () => {
    const { edit, account: isAccount, bots: isBots } = readRoute();
    if (document.visibilityState === 'visible' && !edit && !isAccount && !isBots) leads.refresh();
  };
  const { signal } = stopped;
  addEventListener('hashchange', followRoute, { signal });
  document.addEventListener('visibilitychange', refresh, { signal });
  const timer = setInterval(refresh, REFRESH_EVERY);
  signal.addEventListener('abort', () => {
    clearInterval(timer);
    leads.stop();
    editor.stop();
    bots.stop();
  });

  return { view, start: followRoute, stop: () => stopped.abort() };
}
