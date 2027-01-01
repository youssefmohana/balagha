import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as lib from './site/js/lib.mjs';
import { sectionBody } from './site/js/render.mjs';
import { clean } from './site/js/store.mjs';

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
  assert.equal(clean({ at: 7 }).at, 7); assert.equal(clean({ at: 'x' }).at, null);
});
test('offline cache list names only files that exist', () => {
  const sw = readFileSync(new URL('./site/sw.js', import.meta.url), 'utf8');
  const files = JSON.parse(sw.match(/FILES = (\[[\s\S]*?\]);/)[1].replaceAll("'", '"').replace(/,\s*\]/, ']'));
  assert.ok(files.length > 10);
  for (const f of files) assert.ok(existsSync(new URL(`./site/${f === './' ? 'index.html' : f}`, import.meta.url)), f);
});
test('every printed page number leads to a page that exists', () => {
  const last = book.sections.at(-1).p.at(-1)[1];
  for (let p = 3; p <= last; p++) {
    const { i, page } = lib.pageTarget(book.sections, p);
    assert.ok(page >= p && page <= p + 2, `page ${p} -> ${page}`);
    assert.ok(book.sections[i].p.some((b) => b[1] === page));
  }
});
test('each section is drawn as whole sheets, one per printed page', () => {
  for (const s of book.sections) {
    const html = sectionBody(s, book, '<h1></h1>'), count = (re) => (html.match(re) ?? []).length;
    const pages = new Set(s.p.map((b) => b[1])).size;
    assert.equal(count(/class="page"/g), pages); assert.equal(count(/class="folio"/g), pages); assert.equal(count(/<h1>/g), 1);
    for (const tag of ['section', 'ul', 'div']) assert.equal(count(new RegExp(`<${tag}[ >]`, 'g')), count(new RegExp(`</${tag}>`, 'g')), `${s.t}: ${tag}`);
  }
});
