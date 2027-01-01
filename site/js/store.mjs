// The reader's own data. It stays in this browser; nothing is sent anywhere.
const KEY = 'balagha-site';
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
  };
};

const load = () => {
  try { return clean(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null')); } catch { return clean(null); }
};
let state = load();
// Another open tab saved: take its version, or this tab's next save would erase it.
globalThis.addEventListener?.('storage', (e) => { if (e.key === KEY || e.key === null) state = load(); });
let onFail = () => {};
export const get = () => state;
export const onSaveError = (fn) => { onFail = fn; };
export const set = (patch) => {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (error) { onFail(error); }
  return state;
};
export const without = (object, key) => Object.fromEntries(Object.entries(object).filter(([k]) => k !== String(key)));
