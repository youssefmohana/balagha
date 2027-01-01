// One function per screen: takes the book and the reader's state, returns HTML.
import { ar, cardDeck, cardOptions, esc, findVerses, groupBy, nextCard, tokens } from './lib.mjs';
import { get } from './store.mjs';
import { card, label, question, sectionBody, star, verse, verseTools } from './render.mjs';

const PAGE = 20;
const MAX_STAGE_LENGTH = 110;
const isUnit = (s) => !/مراجع|المصادر/.test(s.t);
const chapters = (sections) => Object.entries(groupBy(sections, (s) => s.ch));
const count = (n, [one, two, few, many]) => (n === 1 ? one : n === 2 ? two : `${ar(n)} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`);
const VERSES = ['شاهد واحد', 'شاهدان', 'شواهد', 'شاهدا'];
const QUESTIONS = ['سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالا'];

export const stageDeck = (book) => book.verses.filter((v) => v.tp && v.m.includes('⟨') && v.m.length < MAX_STAGE_LENGTH && v.ex);
export const stage = (v) => `<p class="ask" id="ask">أي كلمة هي موضع الشاهد؟ اضغط عليها.</p>
  <p class="q big">﴿${tokens(v.m).map((t) => `<button class="w" data-act="guess" data-hit="${t.hit ? 1 : ''}">${esc(t.text)}</button>`).join(' ')}﴾</p>
  <p class="src">${esc(v.ref)}</p>
  <div class="reveal" id="reveal" role="status"></div>
  <div class="row"><button data-act="reveal">أظهر الموضع</button><button data-act="restage">آية أخرى</button></div>`;
export const stageAnswer = (v) => `<strong>${esc(label(v))}</strong> <a href="#v/${v.i}">اقرأ الشرح</a>`;

export const home = (book, staged) => {
  const { done, sec, at } = get(), units = book.sections.filter(isUnit);
  const finished = units.filter((s) => done[s.i]).length;
  const detail = (s) => {
    const verses = s.p.reduce((n, b) => n + (b[0] === 'quiz' ? 0 : b[2].filter((r) => r.v != null).length), 0);
    const questions = s.p.filter((b) => b[0] === 'quiz').length;
    return verses ? count(verses, VERSES) : questions ? count(questions, QUESTIONS) : `ص ${ar(s.pg)}`;
  };
  return `<section class="hero"><i class="tiles"></i>
    <div class="intro"><p class="q basmala">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p><h1 tabindex="-1">دروس في البلاغة القرآنية</h1><p>تأليف د. حسام محمد أيوب<br>جامعة الشرقية، سلطنة عمان</p>
    <a class="go" href="#read/${sec ?? 0}${at == null ? '' : `/${at}`}">${sec == null ? 'ابدأ القراءة' : `تابع: ${esc(book.sections[sec]?.t ?? '')}`}</a></div>
    <div class="niche"><div class="arch"><i class="tiles"></i></div><svg class="rim" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M1 101V40C1 24 30 20 50 1C70 20 99 24 99 40V101Z"/></svg><div class="stage" id="stage">${stage(staged)}</div></div></section>
  <div class="band"><i class="tiles"></i></div>
  <section class="wrap toc"><div class="head"><h2>محتويات الكتاب</h2><p>${finished ? `أتممت ${ar(finished)} من ${ar(units.length)} قسما` : 'تظهر نجمة حمراء بجوار كل قسم تُتمّه'}</p></div>
  ${chapters(book.sections).map(([ch, list]) => `<div class="chap"><h3>${esc(ch)}</h3><ul>${list.map((s) => `<li><a href="#read/${s.i}" class="${done[s.i] ? 'done' : ''}">${star}<span>${esc(s.t)}${done[s.i] ? '<i class="sr"> (أتممته)</i>' : ''}</span><small>${detail(s)}</small></a></li>`).join('')}</ul></div>`).join('')}</section>`;
};

export const read = (book, section) => {
  const { done } = get();
  return `<div class="reader"><aside id="side"><details id="tocbox"><summary>فهرس الكتاب</summary><nav aria-label="فهرس الكتاب">${chapters(book.sections).map(([ch, list]) => `<h4>${esc(ch)}</h4>${list.map((s) => `<a href="#read/${s.i}" class="${done[s.i] ? 'done' : ''}"${s.i === section.i ? ' aria-current="page"' : ''}>${star}${esc(s.t)}</a>`).join('')}`).join('')}</nav></details></aside>
  <article id="txt"><div class="bar"><button data-act="font" data-d="-1" aria-label="تصغير الخط">أ−</button><button data-act="font" data-d="1" aria-label="تكبير الخط">أ+</button>
    <label><input type="checkbox" id="study"> إخفاء الشرح للمذاكرة</label>
    <form id="jump"><label for="pgno">صفحة</label><input id="pgno" inputmode="numeric" maxlength="3" autocomplete="off"><button>انتقل</button></form></div>
  ${sectionBody(section, book, `<header class="unwan"><i class="tiles"></i><p class="kick">${esc(section.ch)}</p><h1 tabindex="-1">${esc(section.t)}</h1></header>`)}
  <nav class="turn" aria-label="تقليب الصفحات"><button data-act="turn" data-d="-1"></button><span id="count" role="status"></span><button class="go" data-act="turn" data-d="1"></button></nav></article></div>`;
};

export const surahs = (book) => {
  const by = groupBy(book.verses.filter((v) => v.tp), (v) => v.s);
  const level = (n) => (n >= 9 ? 4 : n >= 5 ? 3 : n >= 2 ? 2 : n ? 1 : 0);
  return `<section class="wrap"><h1 tabindex="-1">السور في الكتاب</h1><p class="lead">استشهد المؤلف بآيات من ${ar(Object.keys(by).length)} سورة. كلما زادت الشواهد اشتد اللون.</p>
  <div class="atlas">${book.surahs.map((name, i) => {
    const n = by[i + 1]?.length ?? 0;
    return n ? `<a href="#surah/${i + 1}" class="l${level(n)}"><b>${esc(name)}</b><span>${count(n, VERSES)}</span></a>` : `<span class="l0"><b>${esc(name)}</b></span>`;
  }).join('')}</div></section>`;
};
export const surah = (book, number) => {
  const rows = book.verses.filter((v) => v.tp && v.s === number).sort((x, y) => x.a - y.a);
  return `<section class="wrap"><a href="#surahs">كل السور</a><h1 tabindex="-1">سورة ${esc(book.surahs[number - 1])}</h1><p class="lead">${rows.length ? count(rows.length, VERSES) : 'لم يستشهد الكتاب بهذه السورة.'}</p>${rows.map((v) => card(v)).join('')}</section>`;
};

export const verses = (book) => {
  const topics = Object.entries(groupBy(book.verses.filter((v) => v.tp), (v) => v.tp));
  return `<section class="wrap"><h1 tabindex="-1">الشواهد</h1><div class="bar"><input id="vq" type="search" placeholder="كلمة من الآية أو الشرح" aria-label="ابحث في الشواهد"><select id="vt" aria-label="الباب البلاغي"><option value="">كل الأبواب</option>${topics.map(([t, rows]) => `<option value="${esc(t)}">${esc(t)} (${ar(rows.length)})</option>`).join('')}</select></div><div id="list"></div></section>`;
};
export const verseList = (index, query, topic, shown) => {
  const rows = findVerses(index, query).filter((v) => !topic || v.tp === topic);
  return `<p class="lead" role="status">${rows.length ? count(rows.length, VERSES) : 'لا توجد نتائج. جرّب كلمة واحدة، أو اختر «كل الأبواب».'}</p>${rows.slice(0, shown).map((v) => card(v)).join('')}${rows.length > shown ? '<button data-act="more" class="wide">اعرض المزيد</button>' : ''}`;
};
export const pageSize = PAGE;
export const oneVerse = (v) => `<section class="wrap"><a href="#verses">كل الشواهد</a><h1 tabindex="-1">${esc(v.ref)}</h1>${card(v)}</section>`;

const tabs = (on) => `<div class="tabs"><a href="#cards"${on === 'cards' ? ' aria-current="page"' : ''}>بطاقات الظواهر</a><a href="#quiz"${on === 'quiz' ? ' aria-current="page"' : ''}>أسئلة الكتاب</a></div>`;
export const pickCard = (book) => {
  const cited = book.verses.filter((v) => v.tp);
  const v = nextCard(cardDeck(cited), get().cards, Date.now(), Math.random);
  return v && { v, options: cardOptions(v, cited, Math.random), chosen: null };
};
export const cards = (book, current) => {
  const deck = cardDeck(book.verses.filter((v) => v.tp)), seen = Object.values(get().cards);
  const learned = seen.filter((c) => c.box >= 3).length;
  const status = `<p class="lead">رأيت ${ar(seen.length)} من ${ar(deck.length)} بطاقة، وأتقنت ${ar(learned)}.</p><div class="track"><i style="width:${(seen.length / deck.length) * 100}%"></i></div>`;
  if (!current) return `<section class="wrap slim">${tabs('cards')}<h1 tabindex="-1">ما الظاهرة؟</h1>${status}<p class="empty">أنهيت بطاقات اليوم. تعود كل بطاقة للمراجعة في موعدها.</p></section>`;
  const { v, options, chosen } = current, done = chosen != null;
  return `<section class="wrap slim">${tabs('cards')}<h1 tabindex="-1">ما الظاهرة؟</h1>${status}
  <div class="flash"><i class="tiles"></i><p class="q big">${verse(v)}</p><p class="src">${esc(v.ref)}</p></div>
  <div class="op two">${options.map((o) => `<button data-act="pick" data-t="${esc(o)}"${done ? ' disabled' : ''} class="${!done ? '' : o === v.tp ? 'yes' : o === chosen ? 'no' : ''}">${esc(o)}</button>`).join('')}</div>
  ${done ? `<div class="after" role="status"><h3>${chosen === v.tp ? 'صحيح: ' : 'الجواب: '}${esc(label(v))}</h3><p class="ex">${esc(v.ex)}</p><div class="row"><button class="go" data-act="nextcard">البطاقة التالية</button>${verseTools(v)}</div></div>` : '<p class="hint">الأبواب كما صنّف المؤلف الشاهد. البطاقة التي تخطئها تعود قريبا، والتي تصيبها تعود بعد مدة أطول.</p>'}</section>`;
};

export const quiz = (book, chapter) => {
  const rows = book.quiz.filter((x) => !chapter || x.ch === chapter), { ans } = get();
  const done = rows.filter((x) => ans[x.n] != null), right = done.filter((x) => ans[x.n] === x.a).length;
  return `<section class="wrap slim">${tabs('quiz')}<h1 tabindex="-1">أسئلة الكتاب</h1>
  <p class="lead">${done.length ? `${ar(right)} صحيحة من ${ar(done.length)}، والمجموع ${ar(rows.length)}.` : `${count(rows.length, QUESTIONS)} من تدريبات المؤلف.`} لا يتضمن الكتاب مفتاح إجابات، فالإجابات هنا مستخرجة من شرحه مع رقم الصفحة.</p>
  <div class="track"><i style="width:${(done.length / rows.length) * 100}%"></i></div>
  <div class="bar"><select id="qc" aria-label="الفصل"><option value="">كل الفصول</option>${[...new Set(book.quiz.map((x) => x.ch))].map((c) => `<option${c === chapter ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select><button data-act="retry">أعد المحاولة</button></div>
  ${rows.map((x) => question(x, book)).join('')}</section>`;
};

export const saved = (book) => {
  const rows = Object.entries(get().saved).map(([i, x]) => ({ v: book.verses[i], note: x?.note ?? '' })).filter((x) => x.v?.tp);
  return `<section class="wrap"><h1 tabindex="-1">دفتري</h1>${rows.length
    ? `<p class="lead">${count(rows.length, VERSES)}. محفوظ في هذا المتصفح وحده.</p><div class="row"><button data-act="export">نزّل الدفتر ملفا نصيا</button></div>${rows.map(({ v, note }) => `${card(v)}<label class="note">ملاحظتك على ${esc(v.ref)}<textarea data-note="${v.i}" rows="3">${esc(note)}</textarea></label>`).join('')}`
    : '<p class="empty">لم تحفظ شيئا بعد. اضغط «احفظ» تحت أي آية لتجمعها هنا وتكتب ملاحظتك عليها.</p><a class="go" href="#verses">تصفّح الشواهد</a>'}</section>`;
};

export const hits = ({ sections, verses: found, passages }) => {
  const group = (title, rows) => (rows.length ? `<h3>${title}</h3>${rows.join('')}` : '');
  return group('الأقسام', sections.map((s) => `<a href="#read/${s.i}">${esc(s.t)}<small>${esc(s.ch)}</small></a>`))
    + group('الشواهد', found.map((v) => `<a href="#v/${v.i}"><span class="q">${verse(v)}</span><small>${esc(v.ref)}، ${esc(label(v))}</small></a>`))
    + group('نص الكتاب', passages.map((p) => `<a href="#read/${p.sec}/${p.k}"><span class="clip">${esc(p.text)}</span><small>${esc(p.t)}، ص ${ar(p.pg)}</small></a>`));
};
