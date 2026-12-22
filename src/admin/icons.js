/** Line icons on a 24 x 24 grid. Fixed markup of our own, nothing from outside. */
const PATHS = {
  inbox:
    '<path d="M3 13h5l1.500 3h5L16 13h5M5.500 5h13L21 13v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M10 9v11"/>',
  chat: '<path d="M4 5h16v11H9.500L5 20v-4H4z"/><path d="M8.500 10.500h7"/>',
  person:
    '<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.200 3.700-6.500 8-6.500s7.400 2.300 8 6.500"/>',
  people:
    '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c.5-3.700 3-5.700 6.500-5.700s6 2 6.500 5.700M16 4.900a3.500 3.500 0 0 1 0 6.200M18 14.800c2 .8 3.200 2.600 3.500 5.200"/>',
  exit: '<path d="M10 4H5v16h5M9 12h11M16.500 8.500 20 12l-3.500 3.500"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  phone:
    '<path d="M5 4h4l1.500 5-2.300 1.700a12 12 0 0 0 5.100 5.100L15 13.500l5 1.500v4a1.500 1.500 0 0 1-1.600 1.500C10.800 20 4 13.200 3.500 5.600A1.500 1.500 0 0 1 5 4z"/>',
  message: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  spark:
    '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l2.500 2.500M15.500 15.500 18 18M18 6l-2.500 2.500M8.500 15.500 6 18"/>',
  calendar:
    '<rect x="3.500" y="5" width="17" height="15.500" rx="2"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
  contract: '<path d="M6 3h8.500L19 7.500V21H6z"/><path d="M14 3v5h5M9 16.500l2 2 4-4.500"/>',
  tag: '<path d="M3.500 12.500V4h8.500l8.500 8.500-8 8z"/><circle cx="8" cy="8.500" r="1.300"/>',
  pin: '<path d="M12 21c4.700-4.800 7-8.400 7-11.200A7 7 0 0 0 5 9.800C5 12.600 7.300 16.200 12 21z"/><circle cx="12" cy="9.800" r="2.500"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5.300l3.500 2"/>',
  text: '<path d="M4 6h16M4 11h16M4 16h10"/>',
  sum: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.500 7.500h7M8.500 12h.01M12 12h.01M15.500 12h.01M8.500 16.500h.01M12 16.500h.01M15.500 16.500h.01"/>',
  shop: '<path d="M4 10v10h16V10M3 10l1.800-6h14.400L21 10a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5"/>',
  heading: '<path d="M5 5V4h14v1M12 4v16M9 20h6"/>',
  grid: '<rect x="4" y="4" width="6.500" height="6.500" rx="1"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1"/>',
  levels:
    '<path d="m12 3.500 9 4.700-9 4.700-9-4.700zM3 12.500l9 4.700 9-4.700M3 16.500l9 4.700 9-4.700"/>',
  steps:
    '<circle cx="5.500" cy="18" r="2"/><circle cx="18.500" cy="6" r="2"/><path d="M7.500 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7.500"/>',
  photo:
    '<rect x="3" y="4.500" width="18" height="15" rx="2"/><circle cx="8.500" cy="9.500" r="1.500"/><path d="m4 17.500 5-4.500 3 2.500 4-4.500 5 5"/>',
  shield:
    '<path d="M12 3 4.500 6v5.500c0 4.500 3 7.800 7.500 9.500 4.500-1.700 7.500-5 7.500-9.500V6z"/><path d="m8.700 12 2.300 2.300 4.300-4.600"/>',
  question:
    '<circle cx="12" cy="12" r="8.500"/><path d="M9.500 9.700a2.500 2.500 0 1 1 3.700 2.200c-.8.5-1.200 1-1.200 1.900M12 16.700h.01"/>',
  lock: '<rect x="4.500" y="10.500" width="15" height="10" rx="2"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>',
  device:
    '<rect x="3" y="4.500" width="18" height="12" rx="2"/><path d="M9 20.500h6M12 16.500v4"/>',
  back: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  next: '<path d="m14.500 6-6 6 6 6"/>',
};

export function icon(name) {
  const place = document.createElement('span');
  place.className = 'icon';
  place.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;
  return place;
}
