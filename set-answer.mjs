// Changes the correct answer of an exercise in every copy of the data.
// Usage: node set-answer.mjs <book 1|2> <question number> <أ|ب|ج|د>
import { readFileSync, writeFileSync } from 'node:fs';

const LETTERS = 'أبجد', OFFLINE_DATA = /(<script type="application\/json" id="data">)(.*?)(<\/script>)/s;
const [book, number, letter] = process.argv.slice(2), n = Number(number), a = letter?.length === 1 ? LETTERS.indexOf(letter.replace('ا', 'أ')) : -1;
const fail = (why) => { console.error(`${why}\nUsage: node set-answer.mjs <book 1|2> <question number> <أ|ب|ج|د>`); process.exit(1); };
if (!['1', '2'].includes(book)) fail('The book must be 1 or 2.');
if (a < 0) fail('The answer must be one of أ ب ج د.');

const at = (file) => new URL(file, import.meta.url), read = (file) => readFileSync(at(file), 'utf8');
const site = book === '1' ? './site/data/book.json' : './site/data/book2.json', data = JSON.parse(read(site));
const question = data.quiz.find((x) => x.n === n);
if (!question?.o[a]) fail(`Book ${book} has no question ${number} with that option.`);

const set = (quiz) => quiz.map((x) => (x.n === n ? { ...x, a } : x));
writeFileSync(at(site), JSON.stringify({ ...data, quiz: set(data.quiz) }));
if (book === '2') await import('./build-book2-data.mjs');
else {
  for (const [file, indent] of [['./balagha-data.json', 1], ['./mcp/server/data/balagha.json', 0]]) {
    const first = JSON.parse(read(file)), quiz = first.quiz.map((x) => (x.id === n ? { ...x, answer_index: a, answer: x.options[a] } : x));
    writeFileSync(at(file), JSON.stringify({ ...first, quiz }, null, indent));
  }
  writeFileSync(at('./balagha-offline.html'), read('./balagha-offline.html').replace(OFFLINE_DATA, (_, open, body, close) => {
    const [sections, verses, asked, surahs] = JSON.parse(body);
    return `${open}${JSON.stringify([sections, verses, set(asked), surahs])}${close}`;
  }));
}
console.log(`${n}. ${question.q}\n${question.o[question.a]} → ${question.o[a]}`);
