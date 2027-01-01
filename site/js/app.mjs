// Routing, events, audio. Screens live in views.mjs, pure logic in lib.mjs.
import { ar, audioUrls, buildIndex, pageTarget, plain, review, search } from './lib.mjs';
import { FONT, get, onSaveError, set, without } from './store.mjs';
import { label, question } from './render.mjs';
import { currentSheet, showSheet, turnSheet } from './turn.mjs';
import * as views from './views.mjs';

const $ = (id) => document.getElementById(id);
const main = $('main'), root = document.documentElement;
const TITLE = document.title, TOAST_MS = 2600, TYPING_MS = 150, SWIPE = 60;
let book, index, staged, current, chapter = '', shown = views.pageSize, study = false;

const toast = (text) => {
  $('toast').textContent = text; $('toast').classList.add('on');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').classList.remove('on'), TOAST_MS);
};
onSaveError(() => toast('تعذر الحفظ في هذا المتصفح. قد تكون مساحة التخزين ممتلئة أو محظورة.'));

// ---- Recitation: plays the full ayahs, one file each.
const audio = new Audio();
const NO_AUDIO = 'تعذر تشغيل التلاوة. تحقق من الاتصال بالإنترنت.';
let queue = [], playing = null;
const stop = () => { audio.pause(); queue = []; if (playing) { playing.textContent = 'استمع'; playing = null; } };
const advance = () => {
  const [next, ...rest] = queue;
  if (!next) return stop();
  queue = rest; audio.src = next;
  return audio.play().catch((error) => { if (playing && error.name !== 'AbortError') { stop(); toast(NO_AUDIO); } });
};
audio.onended = advance;
audio.onerror = () => { if (playing) { stop(); toast(NO_AUDIO); } };
const play = (button, v) => {
  const again = playing === button;
  stop();
  if (again) return;
  playing = button; button.textContent = 'أوقف'; queue = audioUrls(v); advance();
};

// ---- Screens
const mask = () => main.querySelectorAll('.exp').forEach((e) => {
  e.classList.toggle('hid', study);
  if (study) { e.tabIndex = 0; e.setAttribute('role', 'button'); e.setAttribute('aria-label', 'أظهر الشرح'); } else unmask(e);
});
const unmask = (e) => { e.classList.remove('hid'); for (const a of ['tabindex', 'role', 'aria-label']) e.removeAttribute(a); };
const sectionOf = (i) => book.sections.find((s) => s.p.some((b) => b[0] !== 'quiz' && b[2].some((r) => r.v === i)));
const labelTurn = () => {
  const { sec } = get(), all = [...$('txt').querySelectorAll('.page')], n = all.indexOf(currentSheet());
  const [back, next] = $('txt').querySelectorAll('.turn button');
  back.textContent = n ? 'الصفحة السابقة' : 'القسم السابق'; back.disabled = !n && !sec;
  next.textContent = n < all.length - 1 ? 'الصفحة التالية' : book.sections[sec + 1] ? 'القسم التالي' : 'أتممت الكتاب';
  $('count').textContent = `${ar(n + 1)} من ${ar(all.length)}`;
};
const openSheet = (sheet) => { showSheet(sheet); labelTurn(); };
// One page on or back. Past the last page the section counts as finished and the next one opens.
const turn = (step) => {
  const all = [...$('txt').querySelectorAll('.page')], to = all[all.indexOf(currentSheet()) + step], { sec, done } = get();
  if (to) { stop(); turnSheet(step, () => openSheet(to)); markPlace(); return; }
  if (step > 0 && !done[sec]) { set({ done: { ...done, [sec]: 1 } }); toast('بارك الله فيك، أتممت هذا القسم'); }
  if (!book.sections[sec + step]) { if (step > 0) location.hash = 'home'; return; }
  turnSheet(step, () => {
    history.pushState(null, '', `#read/${sec + step}`); go();
    if (step < 0) openSheet([...$('txt').querySelectorAll('.page')].at(-1));
  });
  markPlace();
};
const flash = (id) => {
  const e = $(id); if (!e) return;
  if (e.closest('#txt .page')) openSheet(e.closest('.page'));
  e.scrollIntoView({ block: e.matches('.page') ? 'start' : 'center' }); e.classList.add('flash-on'); setTimeout(() => e.classList.remove('flash-on'), 2200);
};
const showSection = (i, target) => {
  const section = book.sections[i] ?? book.sections[0];
  if (section.i !== get().sec) set({ sec: section.i, at: null });
  main.innerHTML = views.read(book, section);
  $('tocbox').open = matchMedia('(min-width:1000px)').matches;
  const here = $('side').querySelector('[aria-current]');
  $('side').scrollTop = here.offsetTop - 120;
  $('study').checked = study; mask(); openSheet($('txt').querySelector('.page'));
  if (target) flash(target);
  return section.t;
};
const drawList = () => { stop(); $('list').innerHTML = views.verseList(index, $('vq').value, $('vt').value, shown); };

const routes = {
  home: () => { staged ??= book.verses[216]; main.innerHTML = views.home(book, staged); },
  read: (i, k) => {
    const { sec, at } = get(), para = i == null ? at : k;
    return showSection(i == null ? sec ?? 0 : Number(i), para != null && `b${Number(para)}`);
  },
  page: (p) => { const t = pageTarget(book.sections, Number(p)); return showSection(t.i, `pg${t.page}`); },
  at: (i) => showSection(sectionOf(Number(i))?.i ?? 0, `t${Number(i)}`),
  surahs: () => { main.innerHTML = views.surahs(book); return 'السور'; },
  surah: (n) => { const k = Number(n); if (!book.surahs[k - 1]) return routes.surahs(); main.innerHTML = views.surah(book, k); return `سورة ${book.surahs[k - 1]}`; },
  verses: () => { shown = views.pageSize; main.innerHTML = views.verses(book); drawList(); return 'الشواهد'; },
  v: (i) => { const v = book.verses[i]; if (!v?.tp) return routes.verses(); main.innerHTML = views.oneVerse(v); return v.ref; },
  cards: () => { current ??= views.pickCard(book); main.innerHTML = views.cards(book, current); return 'التدرّب'; },
  quiz: () => { main.innerHTML = views.quiz(book, chapter); return 'أسئلة الكتاب'; },
  saved: () => { main.innerHTML = views.saved(book); return 'دفتري'; },
};
const NAV = { page: 'read', at: 'read', surah: 'surahs', v: 'verses', quiz: 'cards' };
const go = () => {
  const [name, ...args] = location.hash.slice(1).split('/');
  const route = Object.hasOwn(routes, name) ? name : 'home';
  stop(); $('search').close(); $('help').close(); scrollTo(0, 0);
  const title = routes[route](...args);
  document.title = title ? `${title} | ${TITLE}` : TITLE;
  document.querySelectorAll('#nav a').forEach((a) => (a.dataset.nav === (NAV[route] ?? route) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  main.querySelector('h1')?.focus({ preventScroll: true });
};
// Setting the same hash fires no event, so repeat the jump by hand.
const visit = (hash) => { if (location.hash === hash) go(); else location.hash = hash; };
const refresh = () => { const y = scrollY; go(); scrollTo(0, y); };

// ---- Actions on buttons: <button data-act="name">
const revealStage = () => {
  $('stage').querySelectorAll('.w').forEach((w) => { w.disabled = true; w.classList.toggle('hit', Boolean(w.dataset.hit)); });
  $('reveal').innerHTML = views.stageAnswer(staged);
};
const download = (name, text) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const cite = (v) => `﴿${plain(v.m)}﴾ [${v.ref}]\n${label(v)}\n${v.ex}\n(د. حسام محمد أيوب، ${TITLE}، ص ${ar(v.pg)})`;

const actions = {
  play: (b) => play(b, book.verses[b.dataset.i]),
  copy: (b) => navigator.clipboard.writeText(cite(book.verses[b.dataset.i])).then(() => toast('نُسخت الآية مع الشرح والمصدر'), () => toast('تعذر النسخ من هذا المتصفح')),
  share: async (b) => {
    const url = `${location.origin}${location.pathname}#v/${b.dataset.i}`, { ref } = book.verses[b.dataset.i];
    try {
      if (navigator.share) await navigator.share({ title: `${ref} | ${TITLE}`, url });
      else { await navigator.clipboard.writeText(url); toast('نُسخ رابط الآية'); }
    } catch (error) { if (error.name !== 'AbortError') toast('تعذرت المشاركة من هذا المتصفح'); }
  },
  save: (b) => {
    const { saved } = get(), { i } = b.dataset, had = Boolean(saved[i]);
    if (had && saved[i].note && !confirm('ستُحذف ملاحظتك على هذه الآية أيضا. هل تزيلها من دفترك؟')) return;
    set({ saved: had ? without(saved, i) : { ...saved, [i]: { note: '' } } });
    if (location.hash.startsWith('#saved')) { refresh(); return; }
    b.setAttribute('aria-pressed', String(!had)); b.textContent = had ? 'احفظ' : 'في دفتري';
  },
  inbook: (b) => { location.hash = `at/${b.dataset.i}`; },
  guess: (b) => {
    if (b.dataset.hit) { $('ask').textContent = 'أصبت. هذا موضع الشاهد.'; revealStage(); } else { b.classList.add('miss'); $('ask').textContent = 'ليست هذه. جرّب كلمة أخرى.'; }
  },
  reveal: () => { $('ask').textContent = 'موضع الشاهد بالأحمر.'; revealStage(); },
  restage: () => {
    const deck = views.stageDeck(book).filter((v) => v !== staged);
    staged = deck[Math.floor(Math.random() * deck.length)]; $('stage').innerHTML = views.stage(staged);
  },
  turn: (b) => turn(Number(b.dataset.d)),
  font: (b) => {
    const fs = Math.min(FONT.max, Math.max(FONT.min, get().fs + Number(b.dataset.d)));
    set({ fs }); root.style.setProperty('--fs', `${fs}px`);
  },
  more: () => { shown += views.pageSize; drawList(); },
  answer: (b) => {
    const { n, o } = b.dataset; set({ ans: { ...get().ans, [n]: Number(o) } });
    if (location.hash === '#quiz') refresh(); else $(`q${n}`).outerHTML = question(book.quiz[n - 1], book);
    $(`q${n}`).focus({ preventScroll: true });
  },
  retry: () => {
    const reset = new Set(book.quiz.filter((x) => !chapter || x.ch === chapter).map((x) => String(x.n)));
    set({ ans: Object.fromEntries(Object.entries(get().ans).filter(([n]) => !reset.has(n))) }); refresh();
  },
  pick: (b) => {
    const { v } = current, chosen = b.dataset.t, { cards } = get();
    set({ cards: { ...cards, [v.i]: review(cards[v.i], chosen === v.tp, Date.now()) } });
    current = { ...current, chosen }; refresh(); main.querySelector('[data-act=nextcard]').focus({ preventScroll: true });
  },
  nextcard: () => { current = views.pickCard(book); go(); },
  export: () => download('daftar-balagha.txt', Object.entries(get().saved).filter(([i]) => book.verses[i]?.tp)
    .map(([i, x]) => cite(book.verses[i]) + (x?.note ? `\nملاحظتي: ${x.note}` : '')).join('\n\n---\n\n')),
};

const openSearch = () => { if (!document.querySelector('dialog[open]')) { $('search').showModal(); $('q').select(); } };
const runSearch = () => {
  const found = search(index, $('q').value), any = Object.values(found).some((x) => x.length);
  $('hits').innerHTML = any ? views.hits(found) : $('q').value.trim() ? '<p class="empty">لا توجد نتائج. جرّب كلمة واحدة من دون تشكيل.</p>' : '';
};
const debounce = (fn) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, TYPING_MS); }; };
const searchSoon = debounce(runSearch), listSoon = debounce(() => { if ($('vq')) { shown = views.pageSize; drawList(); } });
const isDark = () => (root.dataset.theme ?? (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')) === 'dark';
const themeLabel = () => {
  const dark = isDark(), text = dark ? 'الوضع الفاتح' : 'الوضع الداكن';
  $('theme').querySelector('use').setAttribute('href', dark ? '#sun' : '#moon');
  $('theme').querySelector('span').textContent = text; $('theme').setAttribute('aria-label', text); $('theme').title = text;
  document.querySelector('meta[name=theme-color]').content = dark ? '#101838' : '#ffffff';
};
const openHelp = () => { if (!document.querySelector('dialog[open]')) $('help').showModal(); };
const TOP = 200; // less scrolling than this counts as the start of the page
const markPlace = () => {
  if (!$('txt')) return;
  const sheet = currentSheet(), blocks = [...sheet.querySelectorAll('[id^=b]')], scrolled = sheet.getBoundingClientRect().top < -TOP;
  const block = scrolled ? blocks.find((e) => e.getBoundingClientRect().bottom > innerHeight / 2) : sheet.previousElementSibling.matches('.page') ? blocks[0] : null;
  const at = block ? Number(block.id.slice(1)) : null;
  if (at !== get().at) set({ at });
};

const listen = () => {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b && Object.hasOwn(actions, b.dataset.act)) actions[b.dataset.act](b);
    const hidden = e.target.closest('.hid'); if (hidden) unmask(hidden);
  });
  main.addEventListener('input', ({ target: t }) => {
    if (t.id === 'vq') listSoon();
    if (t.dataset.note) set({ saved: { ...get().saved, [t.dataset.note]: { note: t.value } } });
  });
  main.addEventListener('change', ({ target: t }) => {
    if (t.id === 'vt') { shown = views.pageSize; drawList(); }
    if (t.id === 'qc') { chapter = t.value; go(); }
    if (t.id === 'study') { study = t.checked; mask(); }
  });
  main.addEventListener('submit', (e) => {
    if (e.target.id !== 'jump') return;
    e.preventDefault();
    const page = Number($('pgno').value.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))), last = book.sections.at(-1).p.at(-1)[1];
    if (Number.isInteger(page) && page >= 3 && page <= last) visit(`#page/${page}`); else toast(`اكتب رقما من ٣ إلى ${ar(last)}`);
  });
  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest('input,textarea,select');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); } else if (e.key === '/' && !typing) { e.preventDefault(); openSearch(); } else if (['?', '؟'].includes(e.key) && !typing) openHelp();
    if (e.target.classList.contains('hid') && ['Enter', ' '].includes(e.key)) { e.preventDefault(); unmask(e.target); }
    if (typing || e.ctrlKey || e.altKey || e.metaKey || !$('txt') || document.querySelector('dialog[open]')) return;
    const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
    if (step) turn(step);
  });
  // Swipe right for the next page, left for the previous one. A mostly vertical move is a scroll.
  let from = null;
  main.addEventListener('touchstart', (e) => { from = e.touches.length === 1 && e.target.closest('.page') ? e.touches[0] : null; }, { passive: true });
  main.addEventListener('touchend', (e) => {
    if (!from || !$('txt') || String(getSelection())) return;
    const dx = e.changedTouches[0].clientX - from.clientX, dy = e.changedTouches[0].clientY - from.clientY;
    from = null;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > 2 * Math.abs(dy)) turn(Math.sign(dx));
  }, { passive: true });
  $('find').onclick = openSearch; $('helper').onclick = openHelp; $('q').oninput = searchSoon;
  $('hits').onclick = (e) => { const a = e.target.closest('a'); if (a) { e.preventDefault(); $('search').close(); visit(a.hash); } };
  $('skip').onclick = (e) => { e.preventDefault(); main.focus(); };
  $('theme').onclick = () => { const theme = isDark() ? 'light' : 'dark'; root.dataset.theme = theme; set({ theme }); themeLabel(); };
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', themeLabel);
  addEventListener('scroll', debounce(markPlace), { passive: true });
  addEventListener('hashchange', go);
};

const start = async () => {
  root.style.setProperty('--fs', `${get().fs}px`); themeLabel();
  const response = await fetch('data/book.json');
  if (!response.ok) throw new Error(`book.json: ${response.status}`);
  book = await response.json(); index = buildIndex(book);
  listen(); go();
};
start().catch((error) => {
  console.error(error);
  main.innerHTML = '<p class="wait">تعذر تحميل الكتاب. تحقق من الاتصال ثم أعد تحميل الصفحة.</p>';
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((error) => console.warn('offline copy unavailable:', error));
