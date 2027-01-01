// The extracted text keeps a paragraph whole on the page where it starts. These are the words that open
// each page of the author's PDF when the page begins inside a paragraph, read from the PDF itself.
const OPENING = {
  5: 'من كتب البلاغة التعليمية', 20: 'عظيم، لا يُقْدر', 26: 'أنفسهم من موالاتهم', 50: 'التواب لعباده إذا رجعوا', 52: 'من القرآن. إلا أن الآية',
  55: 'لو يطيعكم في كثير', 58: 'دينكم، وتركتم', 62: 'في البشر، ما هو إلا', 64: 'عطف بيان لأنها', 71: 'الملائكة، وهذا إطناب', 78: 'صاغرين مطيعين',
  100: 'وكقوله تعالى', 116: 'فترة من الزمن', 135: 'سماع تدبر', 139: 'النوع الثالث: الجمل المرسلة', 140: 'صح استعمالها فيما يشبه ما وردت فيه، وقد',
  146: 'للبطل الجوال', 150: 'يفتنوهم بالعذاب', 152: ' قال تعالى ', 160: 'الذين ضلوا وأضلوا',
};
const LAST_PARAGRAPH = { page: 140, stray: /\s*تدريبات\s*$/ }; // the heading printed on page 141
const SOURCES = 166; // the general list of sources opens here, not inside the unit before it

const textOf = (r) => (typeof r === 'string' ? r : Array.isArray(r) ? r[0] : '');
const withText = (r, text) => (typeof r === 'string' ? text : [text]);
const splitBlock = (block, page, words) => {
  const [type, , runs] = block;
  const at = runs.findIndex((r) => textOf(r).includes(words));
  if (at < 0 || runs.filter((r) => textOf(r).includes(words)).length > 1) throw new Error(`page ${page} does not open with one "${words}"`);
  const cut = textOf(runs[at]).indexOf(words), head = textOf(runs[at]).slice(0, cut).trimEnd();
  const before = [...runs.slice(0, at), ...(head ? [withText(runs[at], head)] : [])];
  const after = [withText(runs[at], textOf(runs[at]).slice(cut)), ...runs.slice(at + 1)];
  return before.some((r) => typeof r === 'object' && !Array.isArray(r) || textOf(r).trim()) ? [[type, page - 1, before], [type, page, after, 1]] : [[type, page, after]];
};

export const breakPages = (sections, verses) => {
  const lastOn = new Map(sections.flatMap((s) => s.p).map((block) => [block[1], block]));
  const split = sections.map((s) => ({ ...s, p: s.p.flatMap((block) => {
    const page = block[1] + 1;
    if (!OPENING[page] || lastOn.get(block[1]) !== block) return [block];
    return splitBlock(block, page, OPENING[page]);
  }).map((b) => (b[1] === LAST_PARAGRAPH.page ? [b[0], b[1], b[2].map((r) => (typeof r === 'string' ? r.replace(LAST_PARAGRAPH.stray, '') : r)), ...b.slice(3)] : b)) }));
  const end = split.at(-1), from = split.at(-2);
  const moved = from.p.filter((b) => b[1] >= SOURCES);
  if (!moved.length) throw new Error('the list of sources was not found');
  const placed = [...split.slice(0, -2), { ...from, p: from.p.filter((b) => b[1] < SOURCES) }, { ...end, pg: SOURCES, p: [...moved, ...end.p] }];
  const blocks = placed.flatMap((s) => s.p), missing = Object.keys(OPENING).filter((p) => !blocks.some((b) => b[1] === Number(p)));
  if (missing.length) throw new Error(`no text on pages ${missing}`);
  const pageOf = new Map(blocks.filter((b) => b[0] !== 'quiz').flatMap((b) => b[2].filter((r) => r.v != null).map((r) => [r.v, b[1]])));
  return { sections: placed, verses: verses.map((v) => (pageOf.has(v.i) ? { ...v, pg: pageOf.get(v.i) } : v)) };
};
