// Unified Tech-UI vector icons (consistent 2.5 px stroke, rounded caps/joins). Only presentation attributes; no inline styles (CSP).
const svg = (vb, body, cls = '') => `<svg class="tui${cls ? ' ' + cls : ''}" viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;
const ST = 'fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"';
export const ICON = {
  pause: svg('0 0 24 24', '<rect x="5.5" y="4.5" width="4.5" height="15" rx="2" fill="currentColor"/><rect x="14" y="4.5" width="4.5" height="15" rx="2" fill="currentColor"/>'),
  map: svg('0 0 24 24', `<path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" ${ST}/><path d="M9 4.5v13M15 6.5v13" ${ST}/>`),
  help: svg('0 0 24 24', `<circle cx="12" cy="12" r="9.5" ${ST}/><path d="M9.4 9.2a2.8 2.8 0 1 1 3.9 2.6c-.8.4-1.3 1-1.3 1.9v.5" ${ST}/><circle cx="12" cy="17.5" r="1.35" fill="currentColor"/>`),
  grownup: svg('0 0 24 24', `<circle cx="9" cy="7.2" r="3" ${ST}/><path d="M3.5 19.5c.3-3.5 2.7-5.8 5.5-5.8s5.2 2.3 5.5 5.8" ${ST}/><circle cx="17.2" cy="9.6" r="2.2" ${ST}/><path d="M14.8 19.5c.3-2.4 1.7-4 3.4-4 1.4 0 2.6 1.2 2.8 4" ${ST}/>`),
  speaker: svg('0 0 24 24', `<path d="M4 9.2h3.8l4.7-3.9v13.4l-4.7-3.9H4a1 1 0 0 1-1-1v-3.6a1 1 0 0 1 1-1z" fill="currentColor"/><path d="M15.8 8.6a4.8 4.8 0 0 1 0 6.8M18.6 6a8.5 8.5 0 0 1 0 12" ${ST}/>`),
  note: svg('0 0 24 24', `<path d="M9.5 17.2V6.2l10-2v11" ${ST}/><circle cx="7" cy="17.5" r="2.6" fill="currentColor"/><circle cx="17" cy="15.5" r="2.6" fill="currentColor"/>`),
  bulb: svg('0 0 24 24', `<path d="M12 2.8a6.6 6.6 0 0 0-3.8 12v1.7h7.6v-1.7a6.6 6.6 0 0 0-3.8-12z" fill="#ffd84a" stroke="#1d2433" stroke-width="2.2" stroke-linejoin="round"/><path d="M9.2 19.6h5.6M10.4 22h3.2" stroke="#1d2433" stroke-width="2.3" stroke-linecap="round"/>`),
  star: svg('0 0 24 24', '<path d="M12 2.8l2.8 5.7 6.3.9-4.6 4.5 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.5 6.3-.9z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>', 'star'),
  check: svg('0 0 24 24', `<path d="M4.5 12.5l5 5L19.5 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`),
  back: svg('0 0 24 24', `<path d="M15 4.8L7.8 12 15 19.2" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`),
  play: svg('0 0 24 24', '<path d="M7 4.8l12.5 7.2L7 19.2z" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>'),
  next: svg('0 0 24 24', `<path d="M9 4.8L16.2 12 9 19.2" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`),
  share: svg('0 0 24 24', `<path d="M12 3.5v11.5M7.5 8l4.5-4.5L16.5 8" ${ST}/><path d="M5 12.5v7a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5v-7" ${ST}/>`),
  phone: svg('0 0 48 48', '<rect x="13" y="6" width="22" height="36" rx="5" fill="none" stroke="currentColor" stroke-width="2.8"/><circle cx="24" cy="36.5" r="1.6" fill="currentColor"/><path d="M40 19a14 14 0 0 1-5.5 14" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><path d="M33.5 30l1 4.2 4.2-1" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>'),
  eyes: svg('0 0 24 24', `<path d="M2.5 12s3.8-6 9.5-6 9.5 6 9.5 6-3.8 6-9.5 6-9.5-6-9.5-6z" ${ST}/><circle cx="12" cy="12" r="2.8" fill="currentColor"/>`),
  spin: svg('0 0 24 24', `<path d="M20 12a8 8 0 1 1-2.4-5.7" ${ST}/><path d="M18.5 2.8v4.8h-4.8" ${ST}/>`),
  cloud: svg('0 0 32 20', '<path d="M8.5 17.5a5.5 5.5 0 0 1-.4-11A7.5 7.5 0 0 1 22.8 7.6a4.8 4.8 0 0 1 .7 9.9z" fill="currentColor"/>'),
  ribbon: svg('0 0 24 24', '<circle cx="12" cy="9" r="5.8" fill="#ffcc33" stroke="#1d2433" stroke-width="2"/><path d="M8.2 13.8L6.5 21.5 12 18.8l5.5 2.7-1.7-7.7" fill="#e23b4a" stroke="#1d2433" stroke-width="2" stroke-linejoin="round"/>'),
  left: svg('0 0 24 24', '<path d="M15.5 5.2L8.2 12l7.3 6.8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'),
  right: svg('0 0 24 24', '<path d="M8.5 5.2L15.8 12l-7.3 6.8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'),
  jump: svg('0 0 24 24', '<path d="M5.2 15.5L12 8.2l6.8 7.3" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'),
  restart: svg('0 0 24 24', `<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" ${ST}/><path d="M18.2 3.2v4.6h-4.6" ${ST}/>`),
  zap: svg('0 0 24 24', '<path d="M13.5 2.5L5.5 13h5.8l-1 8.5L18.5 11h-5.8z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
};
