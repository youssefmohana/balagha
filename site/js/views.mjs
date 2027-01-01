// One function per screen: takes the book and the reader's state, returns HTML.
import { BOOK, BOOKS } from './books.mjs';
import { ar, cardDeck, cardOptions, esc, findVerses, groupBy, nextCard, quote, tokens } from './lib.mjs';
import { answers } from './exercises.mjs';
import { get, pageOf } from './store.mjs';
import { arch, card, flip, label, question, star, verse, verseTools } from './render.mjs';

const PAGE = 20;
const MAX_STAGE_LENGTH = 110;
const isUnit = (s) => !/مراجع|المصادر/.test(s.t);
const chapters = (sections) => Object.entries(groupBy(sections, (s) => s.ch));
const count = (n, [one, two, few, many]) => (n === 1 ? one : n === 2 ? two : `${ar(n)} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`);
const ANSWERED = ['إجابة عن تدريب واحد', 'إجابات عن تدريبين', 'تدريبات أجبت عنها', 'تدريبا أجبت عنه'];
const VERSES = ['شاهد واحد', 'شاهدان', 'شواهد', 'شاهدا'];
const QUESTIONS = ['سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالا'];

export const stageDeck = (book) => book.verses.filter((v) => v.s && v.tp && v.m.includes('⟨') && v.m.length < MAX_STAGE_LENGTH && v.ex);
export const stage = (v) => `<p class="ask" id="ask">أي كلمة هي موضع الشاهد؟ اضغط عليها.</p>
  <p class="q big">﴿${tokens(v.m).map((t) => `<button class="w" data-act="guess" data-hit="${t.hit ? 1 : ''}">${esc(t.text)}</button>`).join(' ')}﴾</p>
  <p class="src">${esc(v.ref)}</p>
  <div class="reveal" id="reveal" role="status"></div>
  <div class="row"><button data-act="reveal">أظهر الموضع</button><button data-act="restage">آية أخرى</button></div>`;
export const stageAnswer = (v) => `<strong>${esc(label(v))}</strong> <a href="#v/${v.i}">اقرأ الشرح</a>`;

// A book standing on the start page. Its cover swings open when the reader picks it.
const tome = (b, { page, at }) => {
  const href = `./${b.query}#page/${page ?? 1}${at ? `/${at}` : ''}`;
  return `<li class="b${BOOKS.indexOf(b) + 1}"><a class="tome" href="${href}" data-open tabindex="-1" aria-hidden="true"><span class="solid"><i class="back"></i><i class="top"></i><span class="spine">${b.title}</span>
    <span class="paper"><span class="q">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</span></span><span class="lid"><i class="lining"></i><span class="face"><i class="tiles"></i><svg><use href="#logo"/></svg><b>${b.cover.join('<br>')}</b><small>د. حسام محمد أيوب</small></span></span></span></a>
    <h2>${b.title}</h2><p>${b.about}</p><a class="go" href="${href}" data-open>${page == null ? 'افتح الكتاب' : `تابع من صفحة ${ar(page)}`}<i class="sr"> في ${b.title}</i></a>${b === BOOK ? '' : `<a class="more" href="./${b.query}">محتوياته وشواهده</a>`}</li>`;
};

export const home = (book, staged) => {
  const { done, page, at } = get(), units = book.sections.filter(isUnit);
  const finished = units.filter((s) => done[s.i]).length;
  const detail = (s) => {
    const verses = new Set(s.p.flatMap((b) => (b[0] === 'quiz' ? [] : b[2].map((r) => r.v ?? r.h).filter((i) => i != null)))).size;
    const questions = s.p.reduce((n, b) => n + (b[0] === 'quiz' ? b[2].length : 0), 0);
    return verses ? count(verses, VERSES) : questions ? count(questions, QUESTIONS) : `ص ${ar(s.pg)}`;
  };
  return `<section class="hero"><i class="tiles"></i>
    <div class="intro"><p class="q basmala">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p><h1 tabindex="-1">كتابان في بلاغة القرآن والحديث</h1><p>تأليف د. حسام محمد أيوب<br>جامعة الشرقية، سلطنة عمان</p></div>
    <ul class="books">${BOOKS.map((b) => tome(b, b === BOOK ? { page, at } : { page: pageOf(b) })).join('')}</ul></section>
  <div class="band"><i class="tiles"></i></div>
  <section class="try" id="try"><h2>جرّب من «${BOOK.title}»</h2><div class="niche">${arch}<div class="stage" id="stage">${stage(staged)}</div></div></section>
  <section class="wrap toc"><div class="head"><h2>محتويات «${BOOK.title}»</h2><p>${finished ? `أتممت ${ar(finished)} من ${ar(units.length)} قسما` : 'تظهر نجمة حمراء بجوار كل قسم تُتمّه'}</p></div>
  ${chapters(book.sections).map(([ch, list]) => `<div class="chap"><h3>${esc(ch)}</h3><ul>${list.map((s) => `<li><a href="#read/${s.i}" class="${done[s.i] ? 'done' : ''}">${star}<span>${esc(s.t)}${done[s.i] ? '<i class="sr"> (أتممته)</i>' : ''}</span><small>${detail(s)}</small></a></li>`).join('')}</ul></div>`).join('')}</section>`;
};

export const read = (book) => `<div class="reader"><aside id="side"><details id="tocbox"><summary>فهرس الكتاب</summary><nav aria-label="فهرس الكتاب">${chapters(book.sections).map(([ch, list]) => `<h4>${esc(ch)}</h4>${list.map((s) => `<a href="#read/${s.i}" data-sec="${s.i}">${star}${esc(s.t)}</a>`).join('')}`).join('')}</nav></details></aside>
  <article id="txt"><div class="bar rbar"><button data-act="font" data-d="-1" aria-label="تصغير الخط">أ−</button><button data-act="font" data-d="1" aria-label="تكبير الخط">أ+</button>
    <label class="tool" title="إخفاء الشرح للمذاكرة"><input type="checkbox" id="study"><svg aria-hidden="true"><use href="#eye"/></svg><span>إخفاء الشرح</span></label>
    <button id="focus" class="tool" data-act="focus" aria-pressed="false" title="وضع القراءة"><svg aria-hidden="true"><use href="#openbook"/></svg><span>وضع القراءة</span></button>
    <form id="jump"><label for="pgno">صفحة</label><input id="pgno" aria-label="رقم الصفحة" inputmode="numeric" maxlength="3" autocomplete="off"><span>من ${ar(book.last)}</span><button>انتقل</button></form><div id="along"><i></i></div></div>
  <nav class="turn" aria-label="تقليب الصفحات">${flip('turn', -1, 'السابقة')}${flip('turn', 1, 'التالية')}<span id="count" class="sr" role="status"></span></nav>
  <div id="book"></div>
  <p class="flipnote"><span class="touch">اضغط السهمين، أو اسحب الصفحة يمينا للتالية ويسارا للسابقة</span><span class="keys"><kbd>←</kbd> الصفحة التالية، <kbd>→</kbd> السابقة، <kbd>F</kbd> وضع القراءة</span></p></article></div>`;

export const surahs = (book) => {
  const by = groupBy(book.verses.filter((v) => v.tp && v.s), (v) => v.s);
  const level = (n) => (n >= 9 ? 4 : n >= 5 ? 3 : n >= 2 ? 2 : n ? 1 : 0);
  return `<section class="wrap"><h1 tabindex="-1">السور في الكتاب</h1><p class="lead">استشهد المؤلف بآيات من ${ar(Object.keys(by).length)} سورة. كلما زادت الشواهد اشتد اللون.</p>
  <div class="atlas">${book.surahs.map((name, i) => {
    const n = by[i + 1]?.length ?? 0;
    return n ? `<a href="#surah/${i + 1}" class="l${level(n)}" style="--i:${i}"><b>${esc(name)}</b><span>${count(n, VERSES)}</span></a>` : `<span class="l0" style="--i:${i}"><b>${esc(name)}</b></span>`;
  }).join('')}</div></section>`;
};
export const surah = (book, number) => {
  const rows = book.verses.filter((v) => v.tp && v.s === number).sort((x, y) => x.a - y.a);
  return `<section class="wrap"><a href="#surahs">كل السور</a><h1 tabindex="-1">سورة ${esc(book.surahs[number - 1])}</h1><p class="lead">${rows.length ? count(rows.length, VERSES) : 'لم يستشهد الكتاب بهذه السورة.'}</p>${rows.map((v) => card(v)).join('')}</section>`;
};

export const verses = (book) => {
  const topics = Object.entries(groupBy(book.verses.filter((v) => v.tp), (v) => v.tp));
  return `<section class="wrap"><h1 tabindex="-1">الشواهد</h1><div class="bar"><input id="vq" type="search" placeholder="كلمة من الشاهد أو الشرح" aria-label="ابحث في الشواهد"><select id="vt" aria-label="الباب البلاغي"><option value="">كل الأبواب</option>${topics.map(([t, rows]) => `<option value="${esc(t)}">${esc(t)} (${ar(rows.length)})</option>`).join('')}</select></div><div id="list"></div></section>`;
};
export const verseList = (index, query, topic, shown) => {
  const rows = findVerses(index, query).filter((v) => !topic || v.tp === topic);
  return `<p class="lead" role="status">${rows.length ? count(rows.length, VERSES) : 'لا توجد نتائج. جرّب كلمة واحدة، أو اختر «كل الأبواب».'}</p>${rows.slice(0, shown).map((v) => card(v)).join('')}${rows.length > shown ? '<button data-act="more" class="wide">اعرض المزيد</button>' : ''}`;
};
export const pageSize = PAGE;

const SIMILAR = 3;
const verseLink = (v) => `<a href="#v/${v.i}"><span class="q">${verse(v)}</span><small>${esc(v.ref)}، ${esc(label(v))}</small></a>`;
const block = (title, html) => (html ? `<section><h3>${title}</h3>${html}</section>` : '');
// One verse opened on its own, with everything the book and the reader have on it.
export const ayah = (book, v) => {
  const cited = book.verses.filter((x) => x.tp && x.i !== v.i), here = (x) => x.s === v.s && x.a <= v.b && x.b >= v.a;
  const also = cited.filter(here), alike = cited.filter((x) => x.tp === v.tp && !here(x));
  const similar = [...alike.filter((x) => x.dv === v.dv), ...alike.filter((x) => x.dv !== v.dv)].slice(0, SIMILAR);
  const asked = book.quiz.filter((x) => x.src === v.i || x.v.some((i) => here(book.verses[i])));
  const words = tokens(v.m).map((t, n) => `<span class="wd" style="--n:${Math.min(n, 20)}">${t.hit ? `<mark>${esc(t.text)}</mark>` : esc(t.text)}</span>`).join(' ');
  return `<div class="ayah-top"><button data-act="close">إغلاق</button><span>${ar(book.cited.indexOf(v) + 1)} من ${ar(book.cited.length)}</span></div>
  <div class="ayah-body"><header class="ayah-head"><i class="tiles"></i><h2 id="ayaht" tabindex="-1">${v.s ? 'سورة ' : ''}${esc(v.ref)}</h2><p class="q${v.m.length > 260 ? ' long' : ''}${v.s ? '' : ' had'}">${quote(v, words)}</p></header>
  <div class="row tools2">${verseTools(v)}<button data-act="inbook" data-i="${v.i}">${v.s ? 'موضعها' : 'موضعه'} في الكتاب، ص ${ar(v.pg)}</button></div>
  <section><p class="kick">${esc(v.ch)}${v.ch === v.tp ? '' : `، ${esc(v.tp)}`}</p><h3 class="dev">${esc(v.dv)}</h3><h4>شرح المؤلف</h4><p class="ex">${esc(v.ex)}</p></section>
  <section><label class="note">ملاحظتك على ${v.s ? 'الآية' : 'النص'}<textarea data-note="${v.i}" rows="3" placeholder="اكتب ما فهمته، ويُحفظ في دفترك">${esc(get().saved[v.i]?.note ?? '')}</textarea></label></section>
  ${block('ظواهر أخرى في الآية نفسها', also.map(verseLink).join(''))}${block('اختبر نفسك', asked.map((x) => question(x, book)).join(''))}${block('شواهد مشابهة', similar.map(verseLink).join(''))}<p class="flipnote"><span class="touch">اسحب يمينا ${v.s ? 'للآية التالية' : 'للنص التالي'}، ويسارا ${v.s ? 'للسابقة' : 'للسابق'}</span><span class="keys"><kbd>←</kbd> ${v.s ? 'الآية التالية' : 'النص التالي'}، <kbd>→</kbd> ${v.s ? 'السابقة' : 'السابق'}</span></p></div>
  <nav class="turnbar" aria-label="بين الشواهد">${flip('ayahstep', -1, v.s ? 'الآية السابقة' : 'النص السابق')}${flip('ayahstep', 1, v.s ? 'الآية التالية' : 'النص التالي')}</nav>`;
};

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
  ${rows.map((x) => question(x, book, 'h2')).join('')}</section>`;
};

export const saved = (book) => {
  const rows = Object.entries(get().saved).map(([i, x]) => ({ v: book.verses[i], note: x?.note ?? '' })).filter((x) => x.v?.tp);
  const mine = answers(book, get().written);
  return `<section class="wrap"><h1 tabindex="-1">دفتري</h1>${rows.length || mine.length
    ? `<p class="lead">${[rows.length && count(rows.length, VERSES), mine.length && count(mine.length, ANSWERED)].filter(Boolean).join('، و')}. محفوظ في هذا المتصفح وحده.</p><div class="row"><button data-act="export">نزّل الدفتر ملفا نصيا</button></div>${mine.length ? `<h2 class="part">إجاباتي على تدريبات الكتاب</h2>${mine.map((x) => `<article class="mine"><h3>${esc(x.prompt)}</h3><ol>${x.texts.map((t) => `<li>${esc(t)}</li>`).join('')}</ol><a href="#read/${x.s.i}/${x.k}">عدّلها في الكتاب، ص ${ar(x.page)}</a></article>`).join('')}` : ''}${mine.length && rows.length ? '<h2 class="part">شواهدي</h2>' : ''}${rows.map(({ v, note }) => `${card(v)}<label class="note">ملاحظتك على ${esc(v.ref)}<textarea data-note="${v.i}" rows="3">${esc(note)}</textarea></label>`).join('')}`
    : '<p class="empty">لم تحفظ شيئا بعد. اضغط «احفظ» تحت أي آية لتجمعها هنا وتكتب ملاحظتك عليها. وما تكتبه في تدريبات الكتاب يظهر هنا أيضا.</p><a class="go" href="#verses">تصفّح الشواهد</a>'}</section>`;
};

export const hits = ({ sections, verses: found, passages }) => {
  const group = (title, rows) => (rows.length ? `<h3>${title}</h3>${rows.join('')}` : '');
  return group('الأقسام', sections.map((s) => `<a href="#read/${s.i}">${esc(s.t)}<small>${esc(s.ch)}</small></a>`))
    + group('الشواهد', found.map((v) => `<a href="#v/${v.i}"><span class="q">${verse(v)}</span><small>${esc(v.ref)}، ${esc(label(v))}</small></a>`))
    + group('نص الكتاب', passages.map((p) => `<a href="#read/${p.sec}/${p.k}"><span class="clip">${esc(p.text)}</span><small>${esc(p.t)}، ص ${ar(p.pg)}</small></a>`));
};
