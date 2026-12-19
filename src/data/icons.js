/** Inner markup of the line icons, drawn on a 24 x 24 grid. */
const ICONS = {
  display:
    '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M5 12h14M9 8.5h2.5M14 16.5h2"/><path d="M8.5 15.2h3l-.4 2.6h-2.2z"/>',
  wine: '<path d="M8 3h8l-.6 5.2a3.4 3.4 0 0 1-6.8 0z"/><path d="M12 11.6V20M8.5 20h7M8.6 6.2h6.8"/>',
  glass:
    '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M12 4v16M6.5 9l2.5-2.5M14.5 9 17 6.5M6.8 12.5l1.4-1.4"/>',
  appliances:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="6" y="10" width="12" height="7" rx="1"/><path d="M6.5 7h1.5M10 7h1.5M15.5 7h2"/>',
  fridge:
    '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 6.5l2.5-2M9.5 19.5 12 17.5l2.5 2M4.6 11l2.9.6-1 2.8M19.4 11l-2.9.6 1 2.8"/>',
  drawers:
    '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 9.5h16M4 15h16M10 6.8h4M10 12.2h4M10 17.6h4"/>',
  interior:
    '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M5 10h14M5 15.5h14M8 10V7.4M10.5 10V6.6M13 10V7.4"/><ellipse cx="12" cy="13.2" rx="3" ry=".9"/>',
  hinge: '<circle cx="9" cy="12" r="3.6"/><path d="M12.6 10.3h6.9v3.4h-6.9M17 8v8M7.6 12h2.8"/>',
  lift: '<rect x="4" y="11" width="16" height="9" rx="1.5"/><path d="M12 8.5V3M9.3 5.6 12 2.9l2.7 2.7M7 11 4.5 7.5M17 11l2.5-3.5"/>',
  sink: '<path d="M3 13h18l-1.5 5a2 2 0 0 1-1.9 1.4H6.4A2 2 0 0 1 4.5 18zM9 13V6.5A2.5 2.5 0 0 1 14 6.5v1"/><path d="M14 10.2c.6.8 1 1.3 1 1.8a1 1 0 0 1-2 0c0-.5.4-1 1-1.8z"/>',
  dishwasher:
    '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M4 7h16M7.5 5h1.5M11 5h1.5"/><circle cx="12" cy="14" r="4"/><path d="M10.3 13.2c.9-.9 2.5-.9 3.4 0"/>',
};

export const iconSvg = (id) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[id]}</svg>`;
