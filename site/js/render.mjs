// HTML builders. Every value from the book goes through esc().
import { BOOK } from './books.mjs';
import { ar, esc, quote, tokens } from './lib.mjs';
import { answerLines, DOTS } from './exercises.mjs';
import { get } from './store.mjs';

export const star = '<svg class="st" aria-hidden="true"><use href="#star"/></svg>';
export const label = (v) => (v.dv === v.tp ? v.tp : `${v.tp}، ${v.dv}`);
const words = (v, mark) => tokens(v.m).map((t) => (t.hit && mark ? `<mark>${esc(t.text)}</mark>` : esc(t.text))).join(' ');
export const verse = (v, mark = true) => (v.s ? quote(v, words(v, mark)) : `<span class="had">${quote(v, words(v, mark))}</span>`);

// The verse text itself is the link that opens it.
const openable = (v) => `<a class="open" href="#v/${v.i}" title="افتح ${v.s ? 'الآية' : 'النص'}">${verse(v)}</a>`;
// Previous and next buttons: a chevron on a gold star.
export const flip = (act, step, text) => `<button class="flip" data-act="${act}" data-d="${step}"><span class="orb"><svg aria-hidden="true"><use href="#star"/></svg><svg class="chev" aria-hidden="true"><use href="#chev"/></svg></span><span class="txt">${text}</span></button>`;

export const verseTools = (v) => {
  const on = Boolean(get().saved[v.i]);
  return `${v.s ? `<button data-act="play" data-i="${v.i}" aria-label="استمع إلى ${esc(v.ref)}">استمع</button>` : ''}
    <button data-act="save" data-i="${v.i}" aria-pressed="${on}">${on ? 'في دفتري' : 'احفظ'}</button>
    <button data-act="copy" data-i="${v.i}">انسخ</button>
    <button data-act="share" data-i="${v.i}">شارك</button>`;
};

export const card = (v, { inBook = true } = {}) => `<article class="card" id="v${v.i}">
  <p class="q">${openable(v)}</p>
  <div><h2>${esc(label(v))}</h2><p class="src">${esc(v.ref)}، ص ${ar(v.pg)}</p>
  <p class="ex">${esc(v.ex)}</p>
  <div class="row">${verseTools(v)}${inBook ? `<button data-act="inbook" data-i="${v.i}">${v.s ? 'موضعها' : 'موضعه'} في الكتاب</button>` : ''}</div></div></article>`;

const run = (verses, seen = new Set()) => (r) => {
  if (typeof r === 'string') return esc(r);
  if (Array.isArray(r)) return `<b>${esc(r[0])}</b>`;
  if (r.q) return `<span class="iq">﴿${esc(r.q)}﴾</span>`;
  if (r.h != null) { // a hadith is printed inside the author's sentence, so its words stay in place and open it
    const id = seen.has(r.h) ? '' : ` id="t${r.h}"`; seen.add(r.h);
    return `<a class="open hadith"${id} href="#v/${r.h}" title="افتح النص">${r.b ? `<b>${esc(r.t)}</b>` : esc(r.t)}</a>`;
  }
  const v = verses[r.v];
  return `<span class="vs" id="t${v.i}"><span class="q">${v.tp ? openable(v) : verse(v)}</span><span class="src">${esc(v.ref)}${v.tp ? `، ${esc(label(v))}` : ''}</span>${v.tp ? `<span class="row">${verseTools(v)}</span>` : ''}</span>`;
};
const hasVerse = (block) => Boolean(block) && block[0] !== 'quiz' && block[2].some((r) => r.v != null);

export const question = (x, { verses }, tag = 'h3') => {
  const given = get().ans[x.n], done = given != null;
  const options = x.o.map((o, i) => {
    const mark = !done ? '' : i === x.a ? 'yes' : i === given ? 'no' : '';
    return `<button data-act="answer" data-n="${x.n}" data-o="${i}" class="${mark}"${done ? ' disabled' : ''}>${esc(o)}</button>`;
  }).join('');
  const verdict = done ? `<p class="fb" role="status">${given === x.a ? 'إجابة صحيحة.' : `الإجابة الصحيحة: ${esc(x.o[x.a])}.`} <a href="${x.src != null ? `#v/${x.src}` : `#page/${x.sp}`}">راجع الشرح، ص ${ar(x.sp)}</a></p>` : '';
  return `<section class="qz" id="q${x.n}" tabindex="-1"><${tag}>${ar(x.n)}. ${esc(x.q.replace(/﴿\d+﴾/g, '').replace(/\s+/g, ' '))}</${tag}>${x.v.map((i) => `<p class="q">${verse(verses[i])}</p>`).join('')}<div class="op">${options}</div>${verdict}</section>`;
};

const star8 = '<svg class="crest" aria-hidden="true"><use href="#logo"/></svg>';
const tiles = '<i class="tiles"></i>';
const ARCH = 'M1 101V40C1 24 30 20 50 1C70 20 99 24 99 40V101Z';
export const arch = `<div class="arch">${tiles}</div><svg class="rim" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${ARCH}"/></svg>`;

const cover = () => `${tiles}${star8}<h1>${BOOK.cover.join('<br>')}</h1><p>تأليف<br><b>د. حسام محمد أيوب</b></p><p>جامعة الشرقية، سلطنة عمان</p>`;
const contents = ({ plates, sections, contents: printed }) => {
  const row = (title, page) => `<li><a href="#page/${page}"><span>${esc(title)}</span><b>${ar(page)}</b></a></li>`;
  const end = sections.at(-1), list = (rows) => `<header class="unwan">${tiles}<h1>المحتويات</h1></header><ol class="contents">${rows}</ol>`;
  if (printed) return list(printed.map(([title, page]) => row(title, page)).join(''));
  return list(`${row(sections[0].h, sections[0].pg)}${Object.entries(plates).map(([p, lines]) => row(lines.map((l) => l.replace(/:$/, '')).join(': '), p)).join('')}${row(end.h, end.pg)}`);
};
const plate = ([top, ...rest]) => `<div class="niche">${arch}<div class="plate"><p>${esc(top)}</p><h1>${esc(rest.join(' '))}</h1></div></div>`;

const heading = (s, top) => (top
  ? `<header class="unwan" id="h${s.i}">${tiles}${s.ch === s.h ? '' : `<p class="kick">${esc(s.ch)}</p>`}<h1>${esc(s.h)}</h1></header>`
  : `<h2 class="mid" id="h${s.i}">${esc(s.h)}</h2>`);

// A dotted line becomes a field. The last one of a question says where the book explains it.
const answerField = (s, line, body) => {
  const { k, prompt, n, of, blank, topics } = line, { written } = get();
  let m = 0;
  const html = (blank ? body.replace(/^(<b>)?\s*[-–]\s*/, '$1') : body).replace(DOTS, () => {
    const key = `${s.i}-${k}-${m++}`, which = blank && of > 1 ? ` ${ar(n)}` : '';
    return `<textarea class="ans" data-write="${key}" rows="1" aria-label="إجابتك${which}: ${esc(prompt)}" placeholder="${which ? `الإجابة${which}` : 'اكتب إجابتك هنا'}">${esc(written[key] ?? '')}</textarea>`;
  });
  if (!topics) return html;
  const help = [line.hadith != null ? `<a href="#v/${line.hadith}">اقرأ الحديث</a>` : line.source ? `<a href="#read/${line.source.i}">عد إلى النص، ص ${ar(line.source.pg)}</a>` : '',
    ...topics.map((t) => `<a href="#read/${t.i}">راجع ${esc(t.t)}، ص ${ar(t.pg)}</a>`)].join('');
  return `${html}<span class="aid">${help}<span class="kept" role="status"></span></span>`;
};

const pageBlocks = (items, book) => {
  const lines = new Map();
  const lineOf = (s, k) => { if (!lines.has(s)) lines.set(s, answerLines(s, book.sections)); return lines.get(s).get(k); };
  const draw = run(book.verses);
  let listOpen = false, html = '';
  items.forEach(({ s, k, block }, n) => {
    const [type, , runs, cont] = block, id = `id="b${s.i}-${k}"${cont ? ' data-cont' : ''}`;
    if (listOpen && type !== 'li') { html += '</ul>'; listOpen = false; }
    if (k === 0) html += heading(s, n === 0);
    if (k === s.hk) return;
    if (type === 'quiz') { html += `<div ${id}>${runs.map((q) => question(book.quiz[q - 1], book)).join('')}</div>`; return; }
    const text = runs.map(draw).join(''), line = lineOf(s, k), body = line ? answerField(s, line, text) : text;
    if (type === 'h') html += `<h3 ${id}>${body}</h3>`;
    else if (type === 'li') {
      if (!listOpen) { html += '<ul>'; listOpen = true; }
      html += `<li ${id}${typeof runs[0] === 'string' && /^([٠-٩]|[أ-ي]-)/.test(runs[0]) ? ' class="nb"' : ''}>${body}</li>`;
    } else if (hasVerse(block)) html += `<div ${id}>${body}</div>`;
    else html += `<p ${id}${hasVerse(s.p[k - 1]) ? ' class="exp"' : ''}>${body}</p>`;
  });
  return html + (listOpen ? '</ul>' : '');
};

// One printed page. Its number is the number on the page of the author's PDF.
export const pageSheet = (book, page) => {
  const items = book.pages[page];
  // h3 follows the page's h1 directly, so screen readers are told it is the second level
  const body = items.length ? pageBlocks(items, book).replaceAll('<h3', '<h3 aria-level="2"') : page === 1 ? cover() : page === 2 ? contents(book)
    : book.plates[page] ? plate(book.plates[page]) : '<p class="blank">هذه الصفحة فارغة في الكتاب المطبوع</p>';
  return `<section class="page${page === 1 ? ' cover' : ''}" id="pg${page}" tabindex="-1" aria-label="صفحة ${ar(page)}">${body.includes('<h1') ? '' : `<h1 class="sr">صفحة ${ar(page)}</h1>`}${body}<p class="folio" aria-hidden="true"><span>${ar(page)}</span></p></section>`;
};
