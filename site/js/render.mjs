// HTML builders. Every value from the book goes through esc().
import { ar, esc, tokens } from './lib.mjs';
import { get } from './store.mjs';

export const star = '<svg class="st" aria-hidden="true"><use href="#star"/></svg>';
export const label = (v) => (v.dv === v.tp ? v.tp : `${v.tp}، ${v.dv}`);
const words = (v, mark) => tokens(v.m).map((t) => (t.hit && mark ? `<mark>${esc(t.text)}</mark>` : esc(t.text))).join(' ');
export const verse = (v, mark = true) => `﴿${words(v, mark)}﴾`;

export const verseTools = (v) => {
  const on = Boolean(get().saved[v.i]);
  return `<button data-act="play" data-i="${v.i}" aria-label="استمع إلى ${esc(v.ref)}">استمع</button>
    <button data-act="save" data-i="${v.i}" aria-pressed="${on}">${on ? 'في دفتري' : 'احفظ'}</button>
    <button data-act="copy" data-i="${v.i}">انسخ</button>
    <button data-act="share" data-i="${v.i}">شارك</button>`;
};

export const card = (v, { inBook = true } = {}) => `<article class="card" id="v${v.i}">
  <p class="q">${verse(v)}</p>
  <div><h3>${esc(label(v))}</h3><p class="src">${esc(v.ref)}، ص ${ar(v.pg)}</p>
  <p class="ex">${esc(v.ex)}</p>
  <div class="row">${verseTools(v)}${inBook ? `<button data-act="inbook" data-i="${v.i}">موضعها في الكتاب</button>` : ''}</div></div></article>`;

const run = (verses) => (r) => {
  if (typeof r === 'string') return esc(r);
  if (Array.isArray(r)) return `<b>${esc(r[0])}</b>`;
  if (r.q) return `<span class="iq">﴿${esc(r.q)}﴾</span>`;
  const v = verses[r.v];
  return `<span class="vs" id="t${v.i}"><span class="q">${verse(v)}</span><span class="src">${esc(v.ref)}${v.tp ? `، ${esc(label(v))}` : ''}</span>${v.tp ? `<span class="row">${verseTools(v)}</span>` : ''}</span>`;
};
const hasVerse = (block) => Boolean(block) && block[0] !== 'quiz' && block[2].some((r) => r.v != null);

export const question = (x, { verses }) => {
  const given = get().ans[x.n], done = given != null;
  const options = x.o.map((o, i) => {
    const mark = !done ? '' : i === x.a ? 'yes' : i === given ? 'no' : '';
    return `<button data-act="answer" data-n="${x.n}" data-o="${i}" class="${mark}"${done ? ' disabled' : ''}>${esc(o)}</button>`;
  }).join('');
  const verdict = done ? `<p class="fb" role="status">${given === x.a ? 'إجابة صحيحة.' : `الإجابة الصحيحة: ${esc(x.o[x.a])}.`} <a href="${x.src != null ? `#v/${x.src}` : `#page/${x.sp}`}">راجع الشرح، ص ${ar(x.sp)}</a></p>` : '';
  return `<section class="qz" id="q${x.n}" tabindex="-1"><h3>${ar(x.n)}. ${esc(x.q.replace(/﴿\d+﴾/g, '').replace(/\s+/g, ' '))}</h3>${x.v.map((i) => `<p class="q">${verse(verses[i])}</p>`).join('')}<div class="op">${options}</div>${verdict}</section>`;
};

// One section of the book as sheets, one per printed page. `head` goes on the first sheet.
const endSheet = (page) => `<p class="folio" aria-hidden="true"><span>${ar(page)}</span></p></section>`;
export const sectionBody = (section, book, head = '') => {
  const draw = run(book.verses);
  let page = 0, listOpen = false, html = '';
  section.p.forEach((block, k) => {
    const [type, pg, runs] = block;
    if (listOpen && (type !== 'li' || pg !== page)) { html += '</ul>'; listOpen = false; }
    if (pg !== page) { html += `${page ? endSheet(page) : ''}<section class="page" id="pg${pg}" aria-label="صفحة ${ar(pg)}">${page ? '' : head}`; page = pg; }
    if (type === 'quiz') { html += `<div id="b${k}">${runs.map((n) => question(book.quiz[n - 1], book)).join('')}</div>`; return; }
    const body = runs.map(draw).join('');
    if (type === 'h') {
      const text = runs.map((r) => (typeof r === 'string' ? r : r[0] ?? '')).join('');
      if (!(k < 2 && text.includes(section.t.slice(0, 12)))) html += `<h3 id="b${k}">${esc(text)}</h3>`;
    } else if (type === 'li') {
      if (!listOpen) { html += '<ul>'; listOpen = true; }
      const numbered = typeof runs[0] === 'string' && /^[٠-٩]/.test(runs[0]);
      html += `<li id="b${k}"${numbered ? ' class="nb"' : ''}>${body}</li>`;
    } else if (hasVerse(block)) html += `<div id="b${k}">${body}</div>`;
    else html += `<p id="b${k}"${hasVerse(section.p[k - 1]) ? ' class="exp"' : ''}>${body}</p>`;
  });
  return html + (listOpen ? '</ul>' : '') + endSheet(page);
};
