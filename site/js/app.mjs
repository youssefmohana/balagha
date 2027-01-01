// Routing, events, audio. Screens live in views.mjs, pure logic in lib.mjs.
import { BOOK, BOOKS } from './books.mjs';
import { ar, audioUrls, buildIndex, layout, plain, quote, review, search } from './lib.mjs';
import { FONT, get, onSaveError, set, without } from './store.mjs';
import { answers } from './exercises.mjs';
import { label, pageSheet, question } from './render.mjs';
import { burst, burstAt, reveal, still } from './motion.mjs';
import { currentSheet, turnSheet } from './turn.mjs';
import * as views from './views.mjs';

const $ = (id) => document.getElementById(id);
const main = $('main'), root = document.documentElement;
const TITLE = BOOK.title, TOAST_MS = 2600, TYPING_MS = 150, OPEN_MS = 850, READ_LINE = 140, SWIPE = 60, PAUSE = 350;
let under = null, underTitle = ''; // address of the screen on which a verse is open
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
const stop = () => { audio.pause(); queue = []; if (playing) { playing.textContent = 'استمع'; playing.classList.remove('on'); playing = null; } };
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
  playing = button; button.textContent = 'أوقف'; button.classList.add('on'); queue = audioUrls(v); advance();
};

// ---- Screens
const mask = () => main.querySelectorAll('.exp').forEach((e) => {
  e.classList.toggle('hid', study);
  if (study) { e.tabIndex = 0; e.setAttribute('role', 'button'); e.setAttribute('aria-label', 'أظهر الشرح'); } else unmask(e);
});
const unmask = (e) => { e.classList.remove('hid'); for (const a of ['tabindex', 'role', 'aria-label']) e.removeAttribute(a); };
const READING = ['read', 'page', 'at'];
// Sections that are on a page; a title or blank page belongs to the section around it.
const sectionsOn = (p) => {
  const here = book.sections.filter((s) => s.pg === p || s.p.some((b) => b[1] === p));
  return here.length ? here : [book.sections.findLast((s) => s.pg <= p) ?? book.sections[0]];
};
const markContents = (p) => {
  const here = new Set(sectionsOn(p).map((s) => s.i)), { done } = get();
  $('side').querySelectorAll('[data-sec]').forEach((a) => {
    const i = Number(a.dataset.sec);
    a.classList.toggle('done', Boolean(done[i]));
    if (here.has(i)) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  });
  $('side').scrollTop = $('side').querySelector('[aria-current]').offsetTop - 120;
};
const drawPage = (p) => {
  $('book').innerHTML = pageSheet(book, p); mask(); $('book').querySelectorAll('.ans').forEach((t) => { if (t.value) fit(t); });
  const [back, next] = $('txt').querySelectorAll('.turn button');
  back.disabled = p === 1; next.querySelector('.txt').textContent = p === book.last ? 'الختام' : 'التالية';
  $('count').textContent = `${ar(p)} من ${ar(book.last)}`; $('pgno').value = ar(p); $('along').firstChild.style.width = `${(p / book.last) * 100}%`;
  set({ page: p, at: null }); markContents(p);
  history.replaceState(null, '', `#page/${p}`); under = location.hash; // the address always names the page on screen
  document.title = `صفحة ${ar(p)} | ${TITLE}`;
};
const openPage = (wanted, target) => {
  const p = Number.isInteger(wanted) ? Math.min(book.last, Math.max(1, wanted)) : 1, before = $('book') && get().page;
  if (!before) { main.innerHTML = views.read(book); $('study').checked = study; showFocus(); }
  $('tocbox').open = matchMedia('(min-width:1000px)').matches;
  if (before && before !== p) turnSheet(p - before, () => drawPage(p)); else drawPage(p);
  if (before === p && !target) currentSheet().scrollIntoView({ block: 'start' });
  if (target) flash(target);
};
// One page on or back. Leaving the last page of a section forwards marks it finished.
const turn = (step) => {
  const { page, done } = get(), to = page + step;
  if (to < 1) return;
  const finished = step > 0 ? book.sections.filter((s) => s.p.at(-1)[1] === page && !done[s.i]) : [];
  if (finished.length) {
    set({ done: { ...done, ...Object.fromEntries(finished.map((s) => [s.i, 1])) } });
    toast(`بارك الله فيك، أتممت: ${finished.at(-1).t}`); burst(innerWidth / 2, innerHeight * 0.7);
  }
  if (to > book.last) { location.hash = 'home'; return; }
  stop(); turnSheet(step, () => drawPage(to));
};
// Reading mode: only the page, on warm paper, over the full screen where the browser allows it.
let focused = false;
const showFocus = () => {
  root.classList.toggle('focus', focused);
  const b = $('focus'); if (!b) return;
  b.setAttribute('aria-pressed', String(focused)); b.title = focused ? 'إنهاء وضع القراءة' : 'وضع القراءة'; b.querySelector('span').textContent = b.title;
};
const setFocus = (on) => {
  // The paragraph being read stays where it is on screen.
  const line = [...document.querySelectorAll('#book .page > *')].find((e) => e.getBoundingClientRect().bottom > READ_LINE), was = line?.getBoundingClientRect().top;
  if (on) stop(); // its stop button is hidden in this mode
  focused = on; showFocus();
  const quiet = () => {}; // full screen is a bonus: reading mode works without it
  if (on) root.requestFullscreen?.().catch(quiet); else if (document.fullscreenElement) document.exitFullscreen().catch(quiet);
  if (line) scrollBy(0, line.getBoundingClientRect().top - was);
};
const flash = (id) => {
  const e = $(id); if (!e) return;
  e.scrollIntoView({ block: 'center' }); e.classList.add('flash-on'); setTimeout(() => e.classList.remove('flash-on'), 2200);
};
const drawList = () => { stop(); $('list').innerHTML = views.verseList(index, $('vq').value, $('vt').value, shown); };

const routes = {
  home: () => { staged ??= book.verses[BOOK.demo]; main.innerHTML = views.home(book, staged); },
  read: (i, k) => {
    const s = book.sections[i], { page, at } = get();
    if (!s) return openPage(page ?? 1, i == null && at && `b${at}`);
    if (s.p[k]) return openPage(s.p[k][1], `b${s.i}-${Number(k)}`);
    return openPage(s.pg, book.pages[s.pg][0]?.s !== s && `h${s.i}`);
  },
  page: (p, at) => openPage(Number(p), at && `b${at}`),
  at: (i) => {
    const n = Number(i), p = book.pages.findIndex((items) => items.some(({ block }) => block[0] !== 'quiz' && block[2].some((r) => r.v === n || r.h === n)));
    return openPage(p, `t${n}`);
  },
  surahs: () => { main.innerHTML = views.surahs(book); return 'السور'; },
  surah: (n) => { const k = Number(n); if (!book.surahs[k - 1]) return routes.surahs(); main.innerHTML = views.surah(book, k); return `سورة ${book.surahs[k - 1]}`; },
  verses: () => { shown = views.pageSize; main.innerHTML = views.verses(book); drawList(); return 'الشواهد'; },
  cards: () => { current ??= views.pickCard(book); main.innerHTML = views.cards(book, current); return 'التدرّب'; },
  quiz: () => { main.innerHTML = views.quiz(book, chapter); return 'أسئلة الكتاب'; },
  saved: () => { main.innerHTML = views.saved(book); return 'دفتري'; },
};
const NAV = { page: 'read', at: 'read', surah: 'surahs', quiz: 'cards' };
const verseAt = (hash) => { const [, i] = hash.match(/^#v\/(\d+)$/) ?? []; return book.verses[i]?.tp ? book.verses[i] : null; };
const showVerse = (v) => {
  const box = $('ayah'), opening = !box.open;
  if (opening) underTitle = document.title;
  stop(); box.innerHTML = views.ayah(book, v); document.title = `${v.ref} | ${TITLE}`;
  const at = book.cited.indexOf(v), [back, next] = box.querySelectorAll('.flip');
  back.disabled = at === 0; next.disabled = at === book.cited.length - 1;
  if (opening) box.showModal();
  box.querySelector('h2').focus({ preventScroll: true });
};
// From one open verse to another: the address changes but "back" still leaves in one step.
const swapVerse = (v) => { history.replaceState(history.state, '', `#v/${v.i}`); showVerse(v); };
const stepVerse = (step) => { const next = book.cited[book.cited.indexOf(verseAt(location.hash)) + step]; if (next) swapVerse(next); };
const closeVerse = () => {
  if (history.state?.direct) { history.replaceState(null, '', under); go(false); } else history.back();
};
const go = (fresh = true) => {
  const v = verseAt(location.hash), wasOpen = $('ayah').open;
  if (v && under !== null) { $('search').close(); showVerse(v); return; }
  if (v) { under = v.s ? `#surah/${v.s}` : '#verses'; history.replaceState({ direct: true }, '', location.hash); } // a shared link: its surah, or the list, goes underneath
  $('ayah').close();
  const [name, ...args] = (v ? under : location.hash).slice(1).split('/');
  const route = Object.hasOwn(routes, name) ? name : 'home';
  if (wasOpen && location.hash === under && route !== 'saved') { stop(); document.title = underTitle; return; } // the screen below is still as it was
  stop(); $('search').close(); $('help').close();
  const reading = READING.includes(route);
  if (!reading && focused) setFocus(false);
  if (!reading || !$('book')) scrollTo(0, 0);
  main.classList.toggle('enter', Boolean(fresh)); // entrance motion on arrival, not on a redraw
  const title = routes[route](...args);
  if (!reading) document.title = title ? `${title} | ${TITLE}` : TITLE;
  document.querySelectorAll('#nav a').forEach((a) => (a.dataset.nav === (NAV[route] ?? route) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  main.querySelector('.page, h1')?.focus({ preventScroll: true });
  if (!v) under = location.hash;
  if (v) showVerse(v);
};
// Setting the same hash fires no event, so repeat the jump by hand.
const visit = (hash) => { if (location.hash === hash) go(); else location.hash = hash; };
const refresh = () => { const y = scrollY; go(false); scrollTo(0, y); };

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
const cite = (v) => `${quote(v, plain(v.m))} [${v.ref}]\n${label(v)}\n${v.ex}\n(د. حسام محمد أيوب، ${TITLE}، ص ${ar(v.pg)})`;

// The same verse can be on the screen below and open above it.
const markSaved = (i) => document.querySelectorAll(`[data-act=save][data-i="${i}"]`).forEach((b) => {
  const on = Boolean(get().saved[i]); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'في دفتري' : 'احفظ';
});

const actions = {
  play: (b) => play(b, book.verses[b.dataset.i]),
  copy: (b) => navigator.clipboard.writeText(cite(book.verses[b.dataset.i])).then(() => toast(`${book.verses[b.dataset.i].s ? 'نُسخت الآية' : 'نُسخ النص'} مع الشرح والمصدر`), () => toast('تعذر النسخ من هذا المتصفح')),
  share: async (b) => {
    const url = `${location.origin}${location.pathname}${BOOK.query}#v/${b.dataset.i}`, { ref } = book.verses[b.dataset.i];
    try {
      if (navigator.share) await navigator.share({ title: `${ref} | ${TITLE}`, url });
      else { await navigator.clipboard.writeText(url); toast('نُسخ الرابط'); }
    } catch (error) { if (error.name !== 'AbortError') toast('تعذرت المشاركة من هذا المتصفح'); }
  },
  save: (b) => {
    const { saved } = get(), { i } = b.dataset, had = Boolean(saved[i]);
    if (had && saved[i].note && !confirm('ستُحذف ملاحظتك على هذا الشاهد أيضا. هل تزيلها من دفترك؟')) return;
    set({ saved: had ? without(saved, i) : { ...saved, [i]: { note: '' } } });
    if (location.hash.startsWith('#saved')) { refresh(); return; }
    markSaved(i);
    if (had) document.querySelectorAll(`[data-note="${i}"]`).forEach((t) => { t.value = ''; });
  },
  close: closeVerse,
  ayahstep: (b) => stepVerse(Number(b.dataset.d)),
  inbook: (b) => { location.hash = `at/${b.dataset.i}`; },
  guess: (b) => {
    if (b.dataset.hit) { $('ask').textContent = 'أحسنت! هذا موضع الشاهد.'; revealStage(); burstAt(b); } else { b.classList.add('miss'); $('ask').textContent = 'ليست هذه. جرّب كلمة أخرى.'; }
  },
  reveal: () => { $('ask').textContent = 'موضع الشاهد بالأحمر.'; revealStage(); },
  restage: () => {
    const deck = views.stageDeck(book).filter((v) => v !== staged);
    staged = deck[Math.floor(Math.random() * deck.length)]; $('stage').innerHTML = views.stage(staged);
  },
  turn: (b) => turn(Number(b.dataset.d)),
  focus: () => setFocus(!focused),
  font: (b) => {
    const fs = Math.min(FONT.max, Math.max(FONT.min, get().fs + Number(b.dataset.d)));
    set({ fs }); root.style.setProperty('--fs', `${fs}px`);
  },
  more: () => { shown += views.pageSize; drawList(); },
  answer: (b) => {
    const { n, o } = b.dataset;
    if (book.quiz[n - 1].a === Number(o)) burstAt(b);
    set({ ans: { ...get().ans, [n]: Number(o) } });
    if (location.hash === '#quiz') refresh(); else document.querySelectorAll(`#q${n}`).forEach((q) => { q.outerHTML = question(book.quiz[n - 1], book); });
    [...document.querySelectorAll(`#q${n}`)].at(-1).focus({ preventScroll: true });
  },
  retry: () => {
    const reset = new Set(book.quiz.filter((x) => !chapter || x.ch === chapter).map((x) => String(x.n)));
    set({ ans: Object.fromEntries(Object.entries(get().ans).filter(([n]) => !reset.has(n))) }); refresh();
  },
  pick: (b) => {
    const { v } = current, chosen = b.dataset.t, { cards } = get();
    if (chosen === v.tp) burstAt(b);
    set({ cards: { ...cards, [v.i]: review(cards[v.i], chosen === v.tp, Date.now()) } });
    current = { ...current, chosen }; refresh(); main.querySelector('[data-act=nextcard]').focus({ preventScroll: true });
  },
  nextcard: () => { current = views.pickCard(book); go(); },
  export: () => download(`daftar-${BOOK.key}.txt`, Object.entries(get().saved).filter(([i]) => book.verses[i]?.tp)
    .map(([i, x]) => cite(book.verses[i]) + (x?.note ? `\nملاحظتي: ${x.note}` : ''))
    .concat(answers(book, get().written).map((x) => `${x.prompt}\n${x.texts.map((t) => `- ${t}`).join('\n')}\n(${BOOK.title}، ص ${ar(x.page)})`)).join('\n\n---\n\n')),
};

const openSearch = () => { if (!document.querySelector('dialog[open]')) { $('search').showModal(); $('q').select(); } };
const runSearch = () => {
  const found = search(index, $('q').value), any = Object.values(found).some((x) => x.length);
  $('hits').innerHTML = any ? views.hits(found) : $('q').value.trim() ? '<p class="empty">لا توجد نتائج. جرّب كلمة واحدة من دون تشكيل.</p>' : '';
};
const debounce = (fn) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, TYPING_MS); }; };
// Answer fields grow with the text. The reader is told once the typing stops, not at every letter.
const fit = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
const keptSoon = debounce(() => {
  const t = document.activeElement?.closest?.('[data-write]'); if (!t) return;
  let block = t.closest('[id^=b]'); while (block && !block.querySelector('.kept')) block = block.nextElementSibling;
  if (block) block.querySelector('.kept').textContent = t.value.trim() ? 'حُفظت في دفترك' : '';
});
const searchSoon = debounce(runSearch), listSoon = debounce(() => { if ($('vq')) { shown = views.pageSize; drawList(); } });
const isDark = () => (root.dataset.theme ?? (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')) === 'dark';
const themeLabel = () => {
  const dark = isDark(), text = dark ? 'الوضع الفاتح' : 'الوضع الداكن';
  root.classList.toggle('night', dark && CSS.supports('color', 'light-dark(#000,#fff)'));
  $('theme').querySelector('use').setAttribute('href', dark ? '#sun' : '#moon');
  $('theme').querySelector('span').textContent = text; $('theme').setAttribute('aria-label', text); $('theme').title = text;
  document.querySelector('meta[name=theme-color]').content = dark ? '#101838' : '#ffffff';
};
const openHelp = () => { if (!document.querySelector('dialog[open]')) $('help').showModal(); };
const TOP = 200; // less scrolling than this counts as the start of the page
const markPlace = () => {
  if (!$('txt')) return;
  const sheet = currentSheet();
  const block = sheet.getBoundingClientRect().top < -TOP && [...sheet.querySelectorAll('[id^=b]')].find((e) => e.getBoundingClientRect().bottom > innerHeight / 2);
  const at = block ? block.id.slice(1) : null;
  if (at !== get().at) set({ at });
};

// Right for the next page or verse, left for the previous one. A mostly vertical move is a scroll.
const onSideways = (area, applies, step) => {
  let from = null;
  area.addEventListener('touchstart', (e) => { from = e.touches.length === 1 && applies(e) && !e.target.closest('input,textarea') ? e.touches[0] : null; }, { passive: true });
  area.addEventListener('touchend', (e) => {
    if (!from || String(getSelection())) return;
    const dx = e.changedTouches[0].clientX - from.clientX, dy = e.changedTouches[0].clientY - from.clientY;
    from = null;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > 2 * Math.abs(dy)) step(Math.sign(dx));
  }, { passive: true });
  // The same motion on a touchpad. One gesture sends many events, so wait for it to end before the next step.
  let moved = 0, stepped = false, last = 0;
  area.addEventListener('wheel', (e) => {
    if (!applies(e) || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) <= 2 * Math.abs(e.deltaY)) return;
    if (e.timeStamp - last > PAUSE) { moved = 0; stepped = false; }
    last = e.timeStamp; moved += e.deltaX;
    if (!stepped && Math.abs(moved) > SWIPE) { stepped = true; step(-Math.sign(moved)); }
  }, { passive: true });
};

const listen = () => {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b && Object.hasOwn(actions, b.dataset.act)) actions[b.dataset.act](b);
    const way = e.target.closest('[data-open]'); // the cover opens first, then the book
    if (way && !still() && !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) {
      e.preventDefault(); const book3d = way.closest('li').querySelector('.tome');
      if (!book3d.classList.contains('opening')) { book3d.classList.add('opening'); setTimeout(() => { book3d.classList.remove('opening'); location.assign(way.href); }, OPEN_MS); }
    }
    const hidden = e.target.closest('.hid'); if (hidden) unmask(hidden);
  });
  main.addEventListener('input', ({ target: t }) => {
    if (t.id === 'vq') listSoon();
  });
  document.addEventListener('input', ({ target: t }) => {
    if (t.dataset.write) {
      const { written } = get(), key = t.dataset.write;
      set({ written: t.value.trim() ? { ...written, [key]: t.value } : without(written, key) }); fit(t); keptSoon();
      return;
    }
    if (!t.dataset.note) return;
    set({ saved: { ...get().saved, [t.dataset.note]: { note: t.value } } }); markSaved(t.dataset.note);
  });
  $('ayah').addEventListener('cancel', (e) => { e.preventDefault(); closeVerse(); });
  $('ayah').addEventListener('click', (e) => {
    if (e.target === $('ayah')) closeVerse();
    const v = verseAt(e.target.closest('a')?.hash ?? ''); if (v) { e.preventDefault(); swapVerse(v); }
  });
  main.addEventListener('change', ({ target: t }) => {
    if (t.id === 'vt') { shown = views.pageSize; drawList(); }
    if (t.id === 'qc') { chapter = t.value; go(); }
    if (t.id === 'study') { study = t.checked; mask(); }
  });
  main.addEventListener('submit', (e) => {
    if (e.target.id !== 'jump') return;
    e.preventDefault();
    const page = Number($('pgno').value.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    if (Number.isInteger(page) && page >= 1 && page <= book.last) visit(`#page/${page}`); else toast(`اكتب رقما من ١ إلى ${ar(book.last)}`);
  });
  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest('input:not([type=checkbox]),textarea,select');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); } else if (e.key === '/' && !typing) { e.preventDefault(); openSearch(); } else if (['?', '؟'].includes(e.key) && !typing) openHelp();
    if (e.target.classList.contains('hid') && ['Enter', ' '].includes(e.key)) { e.preventDefault(); unmask(e.target); }
    const arrow = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
    if (arrow && !typing && $('ayah').open) stepVerse(arrow);
    if (typing || e.ctrlKey || e.altKey || e.metaKey || !$('txt') || document.querySelector('dialog[open]')) return;
    if (arrow) turn(arrow);
    if (e.code === 'KeyF' && !e.repeat) setFocus(!focused);
    if (e.key === 'Escape' && focused) setFocus(false);
  });
  onSideways(main, (e) => $('txt') && e.target.closest('.reader'), turn);
  onSideways($('ayah'), () => true, stepVerse);
  $('find').onclick = openSearch; $('helper').onclick = openHelp; $('q').oninput = searchSoon;
  $('hits').onclick = (e) => { const a = e.target.closest('a'); if (a) { e.preventDefault(); $('search').close(); visit(a.hash); } };
  $('skip').onclick = (e) => { e.preventDefault(); main.focus(); };
  $('theme').onclick = () => reveal($('theme'), () => { const theme = isDark() ? 'light' : 'dark'; root.dataset.theme = theme; set({ theme }); themeLabel(); });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', themeLabel);
  addEventListener('scroll', debounce(markPlace), { passive: true });
  let before = 0; // the page buttons step aside while the reader scrolls down, and return on the way up or at the end
  addEventListener('scroll', () => {
    const y = scrollY; if (Math.abs(y - before) < 8) return;
    root.classList.toggle('down', y > before && y > 120 && y + innerHeight < root.scrollHeight - 160); before = y;
  }, { passive: true });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && focused) setFocus(false); });
  main.addEventListener('focusin', ({ target: t }) => { if (t.id === 'pgno') t.select(); });
  addEventListener('hashchange', () => go());
};

const start = async () => {
  root.dataset.book = BOOKS.indexOf(BOOK) + 1; document.title = TITLE; document.querySelector('.brand span').textContent = TITLE;
  root.style.setProperty('--fs', `${get().fs}px`); themeLabel();
  const response = await fetch(BOOK.file);
  if (!response.ok) throw new Error(`${BOOK.file}: ${response.status}`);
  book = await response.json(); book.pages = layout(book); book.cited = book.verses.filter((v) => v.tp).sort((x, y) => x.pg - y.pg || x.i - y.i); index = buildIndex(book);
  const old = get(); if (old.page == null && book.sections[old.sec]) set({ page: book.sections[old.sec].pg });
  listen(); go();
};
start().catch((error) => {
  console.error(error);
  main.innerHTML = '<p class="wait">تعذر تحميل الكتاب. تحقق من الاتصال ثم أعد تحميل الصفحة.</p>';
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((error) => console.warn('offline copy unavailable:', error));
