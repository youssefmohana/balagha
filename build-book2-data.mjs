// Writes the dataset of the second book, in the format of balagha-data.json, from site/data/book2.json.
// Usage: node build-book2-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { layout, plain, quote } from './site/js/lib.mjs';
import { BOOKS } from './site/js/books.mjs';

const book = JSON.parse(readFileSync(new URL('./site/data/book2.json', import.meta.url), 'utf8'));
const { verses, surahs } = book, { title } = BOOKS[1];
const first = JSON.parse(readFileSync(new URL('./balagha-data.json', import.meta.url), 'utf8'));

const cited = (v) => `${quote(v, plain(v.m))} [${v.ref}]`;
const records = verses.filter((v) => v.tp).sort((x, y) => x.pg - y.pg || x.i - y.i).map((v, n) => ({
  id: n + 1, surah: v.s ?? null, surah_name: v.s ? surahs[v.s - 1] : null, ayah_from: v.a ?? null, ayah_to: v.b ?? null, ref: v.ref,
  ayah_text: plain(v.m), highlighted: [...v.m.matchAll(/⟨(.*?)⟩/g)].map((m) => m[1]),
  chapter: v.ch, topic: v.tp, device: v.dv, lead: v.ld, explanation: v.ex, page: v.pg, highlighted_text: v.m.replace(/[⟨⟩]/g, '**'),
}));
const quiz = book.quiz.map((x) => ({
  id: x.n, chapter: x.ch, page: x.pg, question: x.q.replace(/﴿(\d+)﴾/g, (_, i) => cited(verses[i])), options: x.o, answer_index: x.a, answer: x.o[x.a], explanation_page: x.sp,
}));
const words = (r) => (typeof r === 'string' ? r : Array.isArray(r) ? r[0] : r.t ?? (r.q ? `﴿${r.q}﴾` : cited(verses[r.v])));
const exercise = (n) => { const x = quiz[n - 1]; return `${x.id}. ${x.question}\n${x.options.map((o, i) => `${'أبجد'[i]}) ${o}`).join('\n')}`; };
const lines = ({ s, k, block: [type, , runs] }) => [
  ...(k === 0 && s.hk !== 0 ? [s.h] : []), type === 'quiz' ? runs.map(exercise).join('\n') : runs.map(words).join(''),
];
const front = { 1: [title, 'تأليف', first.meta.author, first.meta.affiliation], 2: ['المحتويات', ...book.contents.map(([t, p]) => `${t}: ${p}`)], ...book.plates };
const pages = layout(book).slice(1).map((items, n) => ({ page: n + 1, text: (items.length ? items.flatMap(lines) : front[n + 1]).join('\n') }));

const json = `${JSON.stringify({ meta: { ...first.meta, title }, surahs, records, quiz, pages }, null, 1)}\n`;
for (const file of ['./balagha-data-2.json', './mcp/server/data/balagha-2.json']) writeFileSync(new URL(file, import.meta.url), json);
console.log(`${records.length} records, ${quiz.length} questions, ${pages.length} pages`);
