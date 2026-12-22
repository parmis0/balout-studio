import { formatNumber } from '../../shared/format.js';
import { el } from './el.js';
import { createLeadDetail } from './lead-detail.js';
import { createLeadList } from './lead-list.js';
import { goTo, readRoute } from './route.js';

const SEARCH_DELAY = 300;

/** The list of requests and the open one. `call` runs an API call below /admin. */
export function createLeads({ call, showAlert, setTitle }) {
  const list = createLeadList();
  const detail = createLeadDetail({ onChange: changeLead });
  let shownList = null;
  let shownLead = null;
  let title = 'درخواست‌ها';

  const listKey = ({ status, q, page }) => JSON.stringify([status, q, page]);

  async function loadList() {
    const route = readRoute();
    const key = listKey(route);
    const query = new URLSearchParams({ page: route.page });
    if (route.status) query.set('status', route.status);
    if (route.q) query.set('q', route.q);
    try {
      const { data, meta } = await call('GET', `/leads?${query}`);
      // Another list or page was asked for in the meantime.
      if (
        readRoute().edit ||
        readRoute().account ||
        readRoute().bots ||
        key !== listKey(readRoute())
      )
        return;
      if (meta.page > meta.pageCount) {
        goTo({ page: String(meta.pageCount) }, { replace: true });
        return;
      }
      shownList = key;
      list.show(data, meta, readRoute());
      const fresh = meta.counts.new ?? 0;
      title = `${fresh ? `(${formatNumber(fresh)}) ` : ''}درخواست‌ها`;
      setTitle(title);
    } catch (error) {
      if (shownList === key) showAlert(error.message);
      else list.showError(error.message);
    }
  }

  async function loadLead(id) {
    shownLead = id;
    if (!id) {
      detail.clear();
      return;
    }
    detail.setBusy(true);
    try {
      const { data } = await call('GET', `/leads/${encodeURIComponent(id)}`);
      if (shownLead !== id) return;
      detail.show(data);
      scrollTo(0, 0);
      detail.focus();
    } catch (error) {
      if (shownLead === id) detail.showError(error.message);
    } finally {
      if (shownLead === id) detail.setBusy(false);
    }
  }

  /** Returns whether the change was stored. */
  async function changeLead(method, path, data) {
    const id = shownLead;
    detail.setBusy(true);
    try {
      const answer = await call(method, `/leads/${id}${path}`, data);
      if (shownLead === id) detail.show(answer.data);
      loadList();
      return true;
    } catch (error) {
      showAlert(error.message);
      return false;
    } finally {
      if (shownLead === id) detail.setBusy(false);
    }
  }

  let searchTimer;
  const search = el('input', {
    type: 'search',
    class: 'search',
    'aria-label': 'جست‌وجو در درخواست‌ها',
    placeholder: 'نام، موبایل، محل یا کد پیگیری',
    maxlength: '80',
    onInput() {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(
        () => goTo({ q: search.value.trim(), page: '1', lead: '' }, { replace: true }),
        SEARCH_DELAY,
      );
    },
  });
  list.view.prepend(search);

  return {
    view: el('main', {}, list.view, detail.view),

    show(route) {
      setTitle(title);
      if (document.activeElement !== search) search.value = route.q;
      if (shownList === listKey(route)) list.markOpen(route);
      else loadList();
      if (shownLead !== route.lead) loadLead(route.lead);
    },

    refresh: loadList,
    stop: () => clearTimeout(searchTimer),
  };
}
