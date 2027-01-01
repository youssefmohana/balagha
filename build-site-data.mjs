// Writes site/data/book.json and site/fonts/* from balagha-offline.html, which already holds the structured book.
// Usage: node build-site-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { breakPages } from './page-breaks.mjs';

const html = readFileSync(new URL('./balagha-offline.html', import.meta.url), 'utf8');
const OPEN = '<script type="application/json" id="data">';
const from = html.indexOf(OPEN);
if (from < 0) throw new Error('balagha-offline.html has no data block');
const [rawSections, rawVerses, rawQuiz, surahs] = JSON.parse(html.slice(from + OPEN.length, html.indexOf('</script>', from)));

const { sections, verses } = breakPages(rawSections, rawVerses);
const quiz = rawQuiz.map((q) => (q.src != null && verses[q.src].pg !== rawVerses[q.src].pg ? { ...q, sp: verses[q.src].pg } : q));

// The printed book, page by page: real headings, and the pages that hold only a title.
const printed = Object.fromEntries(JSON.parse(readFileSync(new URL('./balagha-data.json', import.meta.url), 'utf8')).pages.map((p) => [p.page, p.text.split('\n')]));
const last = Math.max(...Object.keys(printed).map(Number));
const headText = ([type, , runs]) => (type === 'h' ? runs.map((r) => (typeof r === 'string' ? r : r[0] ?? '')).join('') : '');
const headed = sections.map((s) => {
  const hk = s.p.findIndex((b, k) => k < 2 && headText(b).includes(s.t.slice(0, 12)));
  const lines = printed[s.p[0][1]], intro = lines.findIndex((l) => l.startsWith('مدخل'));
  const h = hk >= 0 ? headText(s.p[hk]) : s.t === 'المدخل' ? lines.slice(0, intro).join(' ') : lines.find((l) => l.startsWith(s.t))
    ?? (s.pg === 141 ? s.t : null); // printed on page 141, lost in the text extraction
  if (!h) throw new Error(`no printed heading for section ${s.i}: ${s.t}`);
  return { ...s, hk, h: h.replace(/\s*:\s*$/, '') };
});
const filled = new Set(sections.flatMap((s) => s.p.map((b) => b[1])));
const plates = Object.fromEntries(Object.entries(printed).filter(([p]) => p > 2 && !filled.has(Number(p))));
writeFileSync(new URL('./site/data/book.json', import.meta.url), JSON.stringify({ last, plates, sections: headed, verses, quiz, surahs }));


const FACE = /@font-face\{font-family:"([^"]+)";font-weight:(\d+);src:url\(data:font\/woff2;base64,([^)]+)\) format\("woff2"\);(unicode-range:([^;}]+);?)?\}/g;
const faces = [...html.matchAll(FACE)].map(([, family, weight, data, , range]) => {
  const subset = !range ? 'all' : range.startsWith('U+0000') ? 'latin' : 'arabic';
  const file = `${family.toLowerCase().replaceAll(' ', '-')}-${weight}-${subset}.woff2`;
  writeFileSync(new URL(`./site/fonts/${file}`, import.meta.url), Buffer.from(data, 'base64'));
  return `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(${file}) format("woff2");${range ? `unicode-range:${range};` : ''}}`;
});
if (!faces.length) throw new Error('no fonts found');
writeFileSync(new URL('./site/fonts/fonts.css', import.meta.url), `${faces.join('\n')}\n`);
console.log(`${sections.length} sections, ${verses.length} verses, ${quiz.length} questions, ${faces.length} fonts`);
