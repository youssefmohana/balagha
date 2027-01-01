// Pure functions: no DOM, no storage. Covered by site.test.mjs.
const DAY = 86400000;
const BOX_DAYS = [0, 1, 3, 7, 16, 35];
const RECITER = 'https://everyayah.com/data/Husary_128kbps/';
const LIMITS = { sections: 8, verses: 20, passages: 20 };

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const ar = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

// Arabic normalisation: drops diacritics, unifies hamza, alef, ya and ta marbuta. Word breaks are kept.
const word = (s) => s
  .replace(/[\u064b-\u065f\u06d6-\u06ed\u08d0-\u08ff\u0640⟨⟩]/g, '')
  .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[ء\u0670]/g, '').replace(/ا+/g, 'ا').replace(/[^\u0621-\u064a]/g, '');
export const norm = (s) => s.split(/\s+/).map(word).filter(Boolean).join(' ');
// Uthmani spelling is indexed twice (dagger alef dropped, then written) so modern spelling matches.
const verseKey = (s) => `${norm(s)} | ${norm(s.replace(/[وى]\u0670/g, 'ا').replace(/\u0670/g, 'ا'))}`;

const runText = (r) => (typeof r === 'string' ? r : Array.isArray(r) ? r.join('') : r.q ?? r.t ?? '');
export const blockText = ([type, , runs]) => (type === 'quiz' ? '' : runs.map(runText).join(''));

export const buildIndex = ({ sections, verses, surahs }) => ({
  sections: sections.map((s) => ({ item: s, key: norm(`${s.ch} ${s.t}`), label: norm(s.t) })),
  verses: verses.filter((v) => v.tp).map((v) => ({
    item: v, label: norm(`${v.tp} ${v.dv}`), key: `${verseKey(v.m)} | ${norm([v.tp, v.dv, v.ld, v.ex, surahs[v.s - 1]].join(' '))}`,
  })),
  passages: sections.flatMap((s) => s.p.map((block, k) => {
    const text = blockText(block);
    return { item: { sec: s.i, k, pg: block[1], t: s.t, text }, key: norm(text) };
  })).filter((x) => x.key),
});

const rank = (rows, q) => {
  const words = q.split(' ');
  return rows
    .map((x) => ({ x, n: (x.label?.includes(q) ? 4 : 0) + (x.key.includes(q) ? 2 : 0) + (words.every((w) => x.key.includes(w)) ? 1 : 0) }))
    .filter((y) => y.n).sort((a, b) => b.n - a.n).map((y) => y.x.item);
};
export const findVerses = (index, query) => {
  const q = norm(query);
  return q ? rank(index.verses, q) : index.verses.map((x) => x.item);
};
export const search = (index, query) => {
  const q = norm(query);
  return Object.fromEntries(Object.entries(LIMITS).map(([k, n]) => [k, q ? rank(index[k], q).slice(0, n) : []]));
};

// Words of a verse; `hit` marks the words the author coloured (⟨…⟩ in the data).
export const tokens = (marked) => {
  let inside = false;
  return marked.replace(/۞\s*/g, '').split(/\s+/).filter(Boolean).map((raw) => {
    const hit = inside || raw.includes('⟨');
    if (/[⟨⟩]/.test(raw)) inside = raw.lastIndexOf('⟨') > raw.lastIndexOf('⟩');
    return { text: raw.replace(/[⟨⟩]/g, ''), hit };
  });
};
export const plain = (marked) => marked.replace(/[⟨⟩]/g, '');
// A passage without a surah is a hadith, a letter or a sermon: no ayah brackets and no recitation.
export const quote = (v, text) => (v.s ? `﴿${text}﴾` : `«${text}»`);

const pad = (n) => String(n).padStart(3, '0');
export const audioUrls = ({ s, a, b }) => Array.from({ length: b - a + 1 }, (_, i) => `${RECITER}${pad(s)}${pad(a + i)}.mp3`);

// Object.groupBy is missing before Safari 17.4.
export const groupBy = (rows, key) => rows.reduce((all, x) => { (all[key(x)] ??= []).push(x); return all; }, {});

export const shuffle = (list, random) =>
  list.map((x) => [random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

// A topic that is a whole chapter (parables, stories) would give its own answer away.
// Every printed page with its blocks, in book order. Pages with none are title pages or blank.
export const layout = ({ sections, last }) => {
  const pages = Array.from({ length: last + 1 }, () => []);
  for (const s of sections) s.p.forEach((block, k) => pages[block[1]].push({ s, k, block }));
  return pages;
};
export const cardDeck = (verses) => verses.filter((v) => !/(القرآنية|النبوية)$/.test(v.tp) || v.tp === 'الفاصلة القرآنية');
export const cardOptions = (verse, verses, random) => {
  const sameVerse = new Set(verses.filter((v) => v.ref === verse.ref).map((v) => v.tp));
  const topics = (rows) => [...new Set(rows.map((v) => v.tp))].filter((t) => !sameVerse.has(t));
  const deck = cardDeck(verses);
  const near = shuffle(topics(deck.filter((v) => v.ch === verse.ch)), random);
  const far = shuffle(topics(deck.filter((v) => v.ch !== verse.ch)), random);
  return shuffle([verse.tp, ...[...near, ...far].slice(0, 3)], random);
};
export const review = (card, correct, now) => {
  const box = correct ? Math.min((card?.box ?? 0) + 1, BOX_DAYS.length - 1) : 0;
  return { box, due: now + BOX_DAYS[box] * DAY };
};
export const nextCard = (deck, cards, now, random) => {
  const due = deck.filter((v) => cards[v.i] && cards[v.i].due <= now);
  const pool = due.length ? due : deck.filter((v) => !cards[v.i]);
  return pool.length ? pool[Math.floor(random() * pool.length)] : null;
};
