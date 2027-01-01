import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

let child, nextId = 0;
const waiting = new Map();
const send = (body) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...body })}\n`);
const ask = (method, params) => new Promise((ok) => { const id = ++nextId; waiting.set(id, ok); send({ id, method, params }); });
const call = async (name, args = {}) => (await ask('tools/call', { name, arguments: args })).result;

before(async () => {
  child = spawn(process.execPath, [fileURLToPath(new URL('./mcp/server/index.js', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'] });
  createInterface({ input: child.stdout }).on('line', (line) => { const m = JSON.parse(line); waiting.get(m.id)?.(m); });
  await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  send({ method: 'notifications/initialized' });
});
after(() => child.kill());

test('the MCP server ships the same data as the repository', () => {
  const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
  assert.deepEqual(read('./mcp/server/data/balagha.json'), read('./balagha-data.json'));
  assert.deepEqual(read('./mcp/server/data/balagha-2.json'), read('./balagha-data-2.json'));
});
test('README documents every tool the server offers', async () => {
  const readme = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
  const names = (await ask('tools/list')).result.tools.map((t) => t.name);
  assert.equal(names.length, 7);
  const documented = [...readme.matchAll(/^\| `(\w+)`/gm)].map((m) => m[1]);
  for (const name of names) assert.ok(documented.includes(name), name);
});
const CASES = [
  ['get_ayah_balagha', { surah: 'الرحمن', ayah: 26 }, 'الوعظ والإرشاد'],
  ['get_surah_balagha', { surah: 55 }, 'الرحمن'],
  ['search_balagha', { query: 'دار السلام' }, 'يونس'],
  ['list_devices', { topic: 'الاستعارة' }, 'الاستعارة'],
  ['get_device', { device: 'الالتفات' }, 'الالتفات'],
  ['get_book_page', { page: 16 }, 'فائدة الخبر'],
  ['get_quiz', { count: 2 }, 'الإجابة'],
  ['get_ayah_balagha', { surah: 'الكوثر', ayah: 1, book: 2 }, 'من التكلم إلى الغيبة'],
  ['search_balagha', { query: 'السفرجلة', book: 1 }, 'لا نتائج'],
  ['search_balagha', { query: 'من اغتسل يوم الجمعة' }, 'صحيح البخاري: ٨٨١'],
  ['list_devices', { book: 2, topic: 'الطباق' }, 'بلاغة القرآن والحديث: '],
  ['get_book_page', { page: 85, book: 2 }, 'هرقل عظيم الروم'],
  ['get_quiz', { count: 1, book: 2, chapter: 'الأدعية' }, 'بلاغة القرآن والحديث، ص'],
];
for (const [name, args, expected] of CASES) test(`${name} ${JSON.stringify(args)} answers from the book`, async () => {
  const r = await call(name, args);
  assert.ok(!r.isError); assert.ok(r.content[0].text.includes(expected), r.content[0].text.slice(0, 200));
});
test('get_book_page breaks pages where the printed book does', async () => {
  const opening = { 20: 'عظيم، لا يُقْدر', 141: 'تدريبات', 152: 'قال تعالى', 160: 'الذين ضلوا' };
  for (const [page, words] of Object.entries(opening)) assert.ok((await call('get_book_page', { page: Number(page) })).content[0].text.startsWith(`## ص ${page}\n${words}`), `page ${page}`);
  assert.ok((await call('get_book_page', { page: 19 })).content[0].text.endsWith('شيء'));
});
test('the book argument keeps the two books apart', async () => {
  const surah = async (book) => (await call('get_surah_balagha', { surah: 'الفاتحة', limit: 50, ...(book && { book }) })).content[0].text;
  const count = (t, title) => t.split(`المصدر: ${title}`).length - 1;
  const [one, two, both] = [await surah(1), await surah(2), await surah()];
  const [n1, n2] = [count(one, 'فصول في البلاغة القرآنية'), count(two, 'بلاغة القرآن والحديث')];
  assert.ok(n1 && n2); assert.equal(count(one, 'بلاغة القرآن والحديث'), 0); assert.equal(count(two, 'فصول'), 0);
  assert.equal(count(both, ''), n1 + n2);
  assert.match((await call('get_book_page', { page: 150, book: 2 })).content[0].text, /لا يوجد نص/);
});
test('says so when the book does not cover an ayah', async () => {
  const r = await call('get_ayah_balagha', { surah: 114, ayah: 6 });
  assert.ok(!r.isError); assert.match(r.content[0].text, /لم يتناول الكتابان/);
});
test('reports an unknown surah as an error', async () => assert.equal((await call('get_ayah_balagha', { surah: 200, ayah: 1 })).isError, true));
