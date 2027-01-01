import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as lib from './site/js/lib.mjs';
import { pageSheet } from './site/js/render.mjs';
import { clean } from './site/js/store.mjs';
import { answerLines, answers } from './site/js/exercises.mjs';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const book = json('./site/data/book.json');
const { records, quiz } = json('./balagha-data.json');
const cited = book.verses.filter((v) => v.tp);

test('the site carries the same records and answers as the dataset', () => {
  assert.equal(cited.length, records.length);
  for (const r of records) assert.ok(cited.some((v) => v.ref === r.ref && v.pg === r.page && v.ex === r.explanation && v.dv === r.device), r.ref);
  quiz.forEach((q, i) => { assert.equal(book.quiz[i].a, q.answer_index); assert.deepEqual(book.quiz[i].o, q.options); });
});
test('escapes markup', () => assert.equal(lib.esc('<a href="x">\'&'), '&#60;a href=&#34;x&#34;&#62;&#39;&#38;'));
test('modern spelling without diacritics finds Uthmani text', () => {
  const index = lib.buildIndex(book);
  const hit = (q, ref) => assert.ok(lib.search(index, q).verses.some((v) => v.ref === ref), `${q} -> ${ref}`);
  hit('كل من عليها فان', 'الرحمن: ٢٦');
  hit('دار السلام', 'يونس: ٢٥');
  hit('الإنسان ضعيفا', 'النساء: ٢٨');
});
test('search finds topics and body text, and nothing for blank or unmatched queries', () => {
  const index = lib.buildIndex(book);
  assert.ok(lib.search(index, 'الاستعارة').sections.some((s) => s.t === 'الاستعارة'));
  assert.ok(lib.search(index, 'بيعة الرضوان').passages.some((p) => p.pg === 18));
  for (const q of ['', '  ', 'َ', 'زقزقزق']) assert.deepEqual(lib.search(index, q), { sections: [], verses: [], passages: [] });
});
test('splits a verse into words and flags the evidence', () => {
  const { m } = book.verses[216];
  const t = lib.tokens(m);
  assert.deepEqual(t.filter((x) => x.hit).map((x) => x.text), [...m.matchAll(/⟨(.*?)⟩/g)].map((x) => x[1]));
  assert.equal(t.filter((x) => x.hit).length, 2);
  assert.ok(t.every((x) => !/[⟨⟩]/.test(x.text)));
});
test('a highlight spanning several words flags all of them', () =>
  assert.deepEqual(lib.tokens('ا ⟨ب ج⟩ د').map((x) => x.hit), [false, true, true, false]));
test('audio addresses cover the whole range', () =>
  assert.deepEqual(lib.audioUrls({ s: 2, a: 5, b: 6 }).map((u) => u.slice(-10)), ['002005.mp3', '002006.mp3']));
test('every card offers four different topics with exactly one right', () => {
  const deck = lib.cardDeck(cited);
  assert.ok(deck.length > 150);
  for (const v of deck) {
    const o = lib.cardOptions(v, cited, Math.random);
    assert.equal(new Set(o).size, 4);
    assert.ok(o.includes(v.tp));
    const also = cited.filter((x) => x !== v && x.ref === v.ref).map((x) => x.tp);
    assert.ok(o.every((t) => t === v.tp || !also.includes(t)), `second right answer for ${v.ref}`);
  }
});
test('spaced repetition promotes, resets, and serves due cards before new ones', () => {
  const day = 86400000;
  const one = lib.review(undefined, true, 0);
  assert.deepEqual(one, { box: 1, due: day });
  assert.ok(lib.review(one, true, 0).due > one.due);
  assert.equal(lib.review({ box: 4, due: 0 }, false, 0).box, 0);
  const deck = [{ i: 1 }, { i: 2 }, { i: 3 }];
  assert.equal(lib.nextCard(deck, { 2: { box: 1, due: 5 } }, 10, () => 0).i, 2);
  assert.equal(lib.nextCard(deck, { 2: { box: 1, due: 50 } }, 10, () => 0).i, 1);
  assert.equal(lib.nextCard([{ i: 2 }], { 2: { box: 1, due: 50 } }, 10, () => 0), null);
});
test('damaged saved state falls back to defaults instead of breaking the page', () => {
  for (const bad of [null, 5, 'x', [], { ans: 4, fs: 'big', saved: [] }]) {
    const s = clean(bad);
    assert.equal(s.fs, 19); assert.deepEqual(s.ans, {}); assert.deepEqual(s.saved, {});
  }
  assert.equal(clean({ fs: 22, sec: 3 }).sec, 3);
  assert.equal(clean({ at: '6-12' }).at, '6-12'); assert.equal(clean({ at: 7 }).at, null);
  assert.equal(clean({ page: 9 }).page, 9);
});
test('offline cache list names only files that exist', () => {
  const sw = readFileSync(new URL('./site/sw.js', import.meta.url), 'utf8');
  const files = JSON.parse(sw.match(/FILES = (\[[\s\S]*?\]);/)[1].replaceAll("'", '"').replace(/,\s*\]/, ']'));
  assert.ok(files.length > 10);
  for (const f of files) assert.ok(existsSync(new URL(`./site/${f === './' ? 'index.html' : f}`, import.meta.url)), f);
});
const printed = new Map(json('./balagha-data.json').pages.map((p) => [p.page, p.text]));
const laid = { ...book, pages: lib.layout(book) };
const letters = (s) => lib.norm(s).replaceAll(' ', '');
test('the book is pages 1 to 170, each with its own number and well-formed', () => {
  assert.equal(book.last, 170);
  for (let p = 1; p <= book.last; p++) {
    const html = pageSheet(laid, p), count = (re) => (html.match(re) ?? []).length;
    assert.ok(html.includes(`id="pg${p}"`) && html.includes(`<span>${lib.ar(p)}</span></p></section>`), `page ${p}`);
    for (const tag of ['section', 'ul', 'div', 'header']) assert.equal(count(new RegExp(`<${tag}[ >]`, 'g')), count(new RegExp(`</${tag}>`, 'g')), `page ${p}: ${tag}`);
    assert.equal(new Set(html.match(/ id="[^"]+"/g)).size, count(/ id="/g), `page ${p}: repeated id`);
    if (p === 2 || p === 15) assert.match(html, /class="(blank|contents)"/);
  }
});
const blockWords = ({ s, k, block }) => (k === 0 ? `${s.h} ` : '') + (k === s.hk ? '' : block[2].map((r) => (r.v == null ? (typeof r === 'string' ? r : Array.isArray(r) ? r.join('') : r.q) : `${lib.plain(book.verses[r.v].m)} ${book.verses[r.v].ref}`)).join(''));
const sitePage = (p) => letters(laid.pages[p].filter((x) => x.block[0] !== 'quiz').map(blockWords).join(' '));
test('every page has exactly the words of the same page in the dataset and MCP server', () => {
  for (let p = 3; p <= book.last; p++) {
    if (laid.pages[p].some((x) => x.block[0] === 'quiz')) continue; // an exercise stays whole on the page where it starts
    const site = laid.pages[p].length ? sitePage(p) : letters((book.plates[p] ?? []).join(' '));
    assert.equal(site, letters(printed.get(p) ?? ''), `page ${p}`);
  }
});
test('pages that begin inside a paragraph begin with the words printed there', () => {
  const opening = { 5: 'من كتب البلاغة التعليمية', 20: 'عظيم', 26: 'أنفسهم من موالاتهم', 50: 'التواب لعباده', 52: 'من القرآن', 55: 'لو يطيعكم', 58: 'دينكم', 62: 'في البشر', 64: 'عطف بيان', 71: 'الملائكة', 78: 'صاغرين', 100: 'وكقوله', 116: 'فترة من الزمن', 135: 'سماع تدبر', 139: 'النوع الثالث', 140: 'صح استعمالها', 146: 'للبطل الجوال', 150: 'يفتنوهم', 152: 'قال تعالى ولقد جاءكم موسى', 160: 'الذين ضلوا', 166: 'المصادر والمراجع' };
  for (const [p, words] of Object.entries(opening)) assert.ok(sitePage(p).startsWith(letters(words)), `page ${p}`);
});
test('each exercise is on the printed page where it starts', () => {
  for (const q of quiz) assert.ok(laid.pages[q.page].some(({ block }) => block[0] === 'quiz' && block[2].includes(q.id)), `question ${q.id}`);
});

// ---- The second book
const second = json('./site/data/book2.json'), data2 = json('./balagha-data-2.json');
const laid2 = { ...second, pages: lib.layout(second) }, cited2 = second.verses.filter((v) => v.tp);
test('book 2: the dataset carries the records, answers and pages of the site', () => {
  assert.equal(cited2.length, 334); assert.equal(data2.records.length, 334); assert.equal(data2.quiz.length, 140); assert.equal(data2.pages.length, 112);
  for (const r of data2.records) assert.ok(cited2.some((v) => v.ref === r.ref && v.pg === r.page && v.ex === r.explanation && v.dv === r.device), r.ref);
  data2.quiz.forEach((q, i) => { assert.equal(second.quiz[i].a, q.answer_index); assert.equal(q.options.length, 4); assert.ok(q.explanation_page >= 1 && q.explanation_page <= 112); });
  for (const r of data2.records) assert.ok(r.device && r.explanation && r.page && r.ayah_text && (r.surah === null) === (r.ayah_from === null), r.ref);
});
test('book 2: 112 well-formed pages, each with the words of the dataset', () => {
  assert.equal(second.last, 112);
  for (let p = 1; p <= 112; p++) {
    const html = pageSheet(laid2, p), count = (re) => (html.match(re) ?? []).length, text = data2.pages[p - 1].text;
    for (const tag of ['section', 'ul', 'div', 'header', 'a', 'span']) assert.equal(count(new RegExp(`<${tag}[ >]`, 'g')), count(new RegExp(`</${tag}>`, 'g')), `page ${p}: ${tag}`);
    assert.equal(new Set(html.match(/ id="[^"]+"/g)).size, count(/ id="/g), `page ${p}: repeated id`);
    assert.ok(text, `page ${p}`); assert.doesNotMatch(html + text, /undefined|null|NaN|class="blank"/, `page ${p}`);
  }
  const opening = { 9: 'مضى يفسر القرآن', 37: 'النوع الثامن', 85: 'الرسائل المختارة', 107: 'وصالح وشعيب' };
  for (const [p, words] of Object.entries(opening)) assert.ok(data2.pages[p - 1].text.startsWith(words), `page ${p}`);
});
test('book 2: a hadith opens from its words, and has no surah, recitation or ayah brackets', () => {
  for (const v of cited2.filter((x) => !x.s)) {
    const html = pageSheet(laid2, v.pg);
    assert.ok(html.includes(`id="t${v.i}"`), v.ref); assert.ok(!html.includes(`data-act="play" data-i="${v.i}"`)); assert.equal(lib.quote(v, 'x'), '«x»');
  }
  assert.ok(lib.search(lib.buildIndex(second), 'كمثل الحمار').verses.length);
  assert.equal(lib.search(lib.buildIndex(second), 'من اغتسل يوم الجمعة').verses[0].ref, 'صحيح البخاري: ٨٨١');
});
test('book 2: every card offers four topics with one right', () => {
  for (const v of lib.cardDeck(cited2)) { const o = lib.cardOptions(v, cited2, Math.random); assert.equal(new Set(o).size, 4); assert.ok(o.includes(v.tp)); }
});
test('set-answer changes one answer in every copy and nothing else', () => {
  const dir = mkdtempSync(join(tmpdir(), 'balagha-'));
  try {
    for (const f of ['set-answer.mjs', 'build-book2-data.mjs', 'balagha-data.json', 'balagha-data-2.json', 'balagha-offline.html', 'mcp/server/data', 'site/js', 'site/data']) {
      cpSync(fileURLToPath(new URL(f, import.meta.url)), join(dir, f), { recursive: true });
    }
    const text = (f) => readFileSync(join(dir, f), 'utf8'), run = (...args) => execFileSync(process.execPath, [join(dir, 'set-answer.mjs'), ...args], { stdio: 'pipe' });
    const files = { 1: ['balagha-data.json', 'mcp/server/data/balagha.json', 'site/data/book.json', 'balagha-offline.html'], 2: ['balagha-data-2.json', 'mcp/server/data/balagha-2.json', 'site/data/book2.json'] };
    for (const [b, n] of [['1', '1'], ['2', '121']]) {
      const before = files[b].map(text), old = JSON.parse(before[0]).quiz[n - 1].answer_index, other = (old + 1) % 4;
      run(b, n, 'أبجد'[other]);
      files[b].forEach((f, i) => assert.notEqual(text(f), before[i], f));
      const changed = JSON.parse(text(files[b][0])).quiz[n - 1];
      assert.equal(changed.answer_index, other); assert.equal(changed.answer, changed.options[other]);
      run(b, n, 'أبجد'[old]);
      files[b].forEach((f, i) => assert.equal(text(f), before[i], f));
    }
    for (const bad of [['3', '1', 'أ'], ['1', '999', 'أ'], ['1', '1', 'x'], []]) assert.throws(() => run(...bad));
  } finally { rmSync(dir, { recursive: true }); }
});
test('every dotted answer line is a field, and no dots are left on the pages', () => {
  const data = json('./site/data/book2.json'), two = { ...data, pages: lib.layout(data) };
  let fields = 0;
  for (let p = 1; p <= two.last; p++) { const html = pageSheet(two, p); fields += html.match(/data-write=/g)?.length ?? 0; assert.doesNotMatch(html, /…{5}/, `page ${p}`); }
  const dots = two.sections.flatMap((s) => s.p).filter((b) => b[0] !== 'quiz').map(lib.blockText).join('\n').match(/…{5,}/g).length;
  assert.equal(fields, dots);
});
test('a question names its answers, its text and the section that explains it', () => {
  const { sections } = json('./site/data/book2.json'), s = sections[75], lines = [...answerLines(s, sections).values()].sort((a, b) => a.n - b.n);
  assert.deepEqual(lines.map((x) => [x.n, x.of]), [[1, 3], [2, 3], [3, 3]]);
  const mixed = [...answerLines(sections[111], sections).values()].filter((x) => x.page === 92).sort((a, b) => a.k - b.k).slice(0, 4);
  assert.deepEqual(mixed.map((x) => [x.prompt, x.n, x.of]), [['المشبه', 1, 0], ['المشبه به', 1, 0], ['وجه الشبه', 1, 1], ['وجه الشبه', 1, 1]]);
  assert.match(lines[0].prompt, /^استخرج من الحديث السابق ثلاثة تشبيهات/);
  assert.equal(lines[2].hadith, 355); assert.deepEqual(lines[2].topics.map((x) => x.t), ['التشبيه']);
});
test('the notebook groups written answers by question and skips empty ones', () => {
  const two = json('./site/data/book2.json'), written = { '75-6-0': 'ثالثا', '75-4-0': 'أولا', '75-5-0': '  ', '999-1-0': 'x' };
  assert.deepEqual(answers(two, written).map((x) => [x.page, x.texts]), [[71, ['أولا', 'ثالثا']]]);
  assert.deepEqual(clean({ written: { '75-4-0': 'أ', b: 3 } }).written, { '75-4-0': 'أ' });
});
