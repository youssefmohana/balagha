// The dotted lines the author left for answers. Pure: no DOM, no storage. Covered by site.test.mjs.
import { blockText, norm } from './lib.mjs';

export const DOTS = /…{5,}/g;
const MAX_TOPICS = 3;
// A word in the question (as norm() writes it) and the section of the book that explains it.
const TOPICS = [
  [/تشبيه|الشبه|المشبه/, 'التشبيه'], [/الصوره الفنيه/, 'الاستعارة'], [/جناس/, 'الجناس'], [/سجع/, 'الفاصلة القرآنية'], [/طباق/, 'الطباق'],
  [/المقابله/, 'المقابلة'], [/التصدير/, 'التصدير'], [/الموازنه/, 'الموازنة'], [/التقسيم/, 'التقسيم والجمع والتفريق'], [/شرط/, 'التقييد'],
  [/الخبري|توكيد|تاكيد/, 'الأسلوب الخبري'], [/الامر|النداء|لعل|الانشايي/, 'الأسلوب الإنشائي'], [/تقديم/, 'التقديم والتأخير'], [/عقده/, 'الأحداث'],
];
const isBlank = (text) => text.replace(DOTS, '').replace(/[\s\-–.]/g, '') === '' && text.includes('…');
const isLine = (block) => Boolean(block) && block[0] !== 'quiz' && blockText(block).search(DOTS) >= 0;

// Each block of a section with answer lines: its question, its number among the answers, and on the last line of a question, where to look for help.
export const answerLines = (s, sections) => {
  const found = new Map(), texts = s.p.map(blockText);
  let asked = '', group = [];
  const count = ({ prompt }) => group.filter((x) => x.blank && x.prompt === prompt).length;
  const close = () => {
    const own = norm(group.map((x) => x.prompt).join(' ')), at = group.at(-1);
    const topics = TOPICS.filter(([words]) => words.test(own)).map(([, title]) => sections.find((x) => x.t === title)).filter((x) => x && x !== s).slice(0, MAX_TOPICS);
    const hadith = s.p.flatMap((b) => (b[0] === 'quiz' ? [] : b[2])).find((r) => r.h != null)?.h;
    const source = sections.find((x) => x.ch === s.ch && x.t !== 'المدخل');
    found.set(at.k, { ...at, of: count(at), topics, hadith: hadith ?? null, source: hadith == null && source !== s ? source : null });
    for (const x of group.slice(0, -1)) found.set(x.k, { ...x, of: count(x) });
    group = [];
  };
  s.p.forEach((block, k) => {
    if (!isLine(block)) { if (k !== s.hk && texts[k].trim()) asked = texts[k]; return; }
    const blank = isBlank(texts[k]);
    if (!blank) asked = texts[k].replace(DOTS, ''); // a line under «وجه الشبه: ……» continues that answer
    const line = { k, page: block[1], blank, prompt: asked.trim().replace(/\s+/g, ' ').replace(/\s*:$/, '') };
    group.push({ ...line, n: count(line) + 1 });
    if (!isLine(s.p[k + 1])) close();
  });
  return found;
};

// What the reader wrote, in book order: one row for each question.
export const answers = ({ sections }, written) => sections.flatMap((s) => {
  const mine = Object.keys(written).filter((key) => key.startsWith(`${s.i}-`) && written[key].trim());
  if (!mine.length) return [];
  const rows = [];
  for (const { k, page, prompt } of [...answerLines(s, sections).values()].sort((a, b) => a.k - b.k)) {
    const texts = mine.filter((key) => key.startsWith(`${s.i}-${k}-`)).sort().map((key) => written[key].trim());
    if (!texts.length) continue;
    if (rows.at(-1)?.prompt === prompt) rows.at(-1).texts.push(...texts); else rows.push({ s, k, page, prompt, texts });
  }
  return rows;
});
