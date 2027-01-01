// The reader's own data. It stays in this browser; nothing is sent anywhere.
import { BOOK, BOOKS } from './books.mjs';

const KEY = BOOK.key, MAIN = BOOKS[0].key; // the theme and font size of every book are kept with the first one
export const FONT = { min: 16, max: 30, initial: 19 };

const map = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
export const clean = (raw) => {
  const s = map(raw);
  return {
    fs: Number.isFinite(s.fs) ? Math.min(FONT.max, Math.max(FONT.min, s.fs)) : FONT.initial,
    theme: ['light', 'dark'].includes(s.theme) ? s.theme : null,
    page: Number.isInteger(s.page) ? s.page : null,
    sec: Number.isInteger(s.sec) ? s.sec : null, // place saved by the first version, read once and replaced by `page`
    at: /^\d+-\d+$/.test(s.at) ? s.at : null, // paragraph reached, as section-block
    done: map(s.done), ans: map(s.ans), saved: map(s.saved), cards: map(s.cards),
    written: Object.fromEntries(Object.entries(map(s.written)).filter(([, x]) => typeof x === 'string')), // answers on the dotted lines
  };
};

const read = (key) => {
  try { return clean(JSON.parse(globalThis.localStorage?.getItem(key) ?? 'null')); } catch { return clean(null); }
};
export const pageOf = (book) => read(book.key).page;
const load = () => { const { fs, theme } = read(MAIN); return { ...read(KEY), fs, theme }; };
let state = load();
// Another open tab saved: take its version, or this tab's next save would erase it.
globalThis.addEventListener?.('storage', (e) => { if ([KEY, MAIN, null].includes(e.key)) state = load(); });
let onFail = () => {};
export const get = () => state;
export const onSaveError = (fn) => { onFail = fn; };
export const set = (patch) => {
  state = { ...state, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    if (KEY !== MAIN && ('fs' in patch || 'theme' in patch)) localStorage.setItem(MAIN, JSON.stringify({ ...read(MAIN), ...patch }));
  } catch (error) { onFail(error); }
  return state;
};
export const without = (object, key) => Object.fromEntries(Object.entries(object).filter(([k]) => k !== String(key)));
