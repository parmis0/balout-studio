/*
 * What the panel shows is kept in the part of the address after #, so the back button, reloading and
 * bookmarks work. That part never leaves the browser, so no customer's name ends up in a server log.
 */

const defaults = { status: '', q: '', page: '1', lead: '', edit: '', account: '', bots: '' };

export const readRoute = () => ({
  ...defaults,
  ...Object.fromEntries(new URLSearchParams(location.hash.slice(1))),
});

export function routeLink(changes) {
  const entries = Object.entries({ ...readRoute(), ...changes });
  const changed = entries.filter(([name, value]) => name in defaults && value !== defaults[name]);
  return `#${new URLSearchParams(changed)}`;
}

/** `replace` leaves no step for the back button, for example while typing a search. */
export function goTo(changes, { replace = false } = {}) {
  const link = routeLink(changes);
  if (link === (location.hash || '#')) return;
  if (!replace) {
    location.hash = link;
    return;
  }
  history.replaceState(null, '', link);
  dispatchEvent(new HashChangeEvent('hashchange'));
}
