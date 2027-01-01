import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let child, url;
before(async () => {
  child = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
  url = await new Promise((ok) => child.stdout.on('data', (d) => ok(String(d).match(/http:\S+/)[0])));
});
after(() => child.kill());
const post = (body, headers = {}) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const call = async (name, args) => (await (await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })).json());
const data = (r) => JSON.parse(r.result.content[0].text);

test('returns the queried key for every ayah of a multi-ayah record', async () => {
  const page = data(await call('get_balagha_by_page', { page: 532 })).data;
  assert.ok(page.some((e) => e.surah === 55 && e.ayah === 26));
  assert.ok(data(await call('get_balagha_by_ayah', { surah: 55, ayah: 26 })).data.every((a) => a.verseKey === '55:26' && a.sourcePage > 0));
});
test('every atom states the range its phrase really comes from', async () => {
  const { records } = JSON.parse(readFileSync(new URL('./balagha-data.json', import.meta.url), 'utf8'));
  const multi = records.filter((r) => r.ayah_from !== r.ayah_to);
  assert.ok(multi.length > 0);
  for (const r of multi) {
    const atoms = data(await call('get_balagha_by_ayah', { surah: r.surah, ayah: r.ayah_to })).data;
    assert.ok(atoms.some((a) => a.passageRef === `${r.surah}:${r.ayah_from}-${r.ayah_to}` && a.explanation === r.explanation));
  }
});
test('ayah records come from both books, each with its own title', async () => {
  const titles = new Set(data(await call('get_balagha_by_ayah', { surah: 55, ayah: 26 })).data.map((a) => a.sourceBook));
  assert.deepEqual([...titles], ['فصول في البلاغة القرآنية', 'بلاغة القرآن والحديث']);
});
test('survives malformed requests that used to stop it', async () => {
  const { port } = new URL(url);
  const raw = (path, headers) => new Promise((ok, no) => request({ port, path, headers }, (r) => { r.resume(); ok(r.statusCode); }).on('error', no).end());
  assert.equal(await raw('//', {}), 404);
  assert.equal(await raw('//', { origin: 'https://evil.example' }), 403);
  for (const params of [null, 5, { name: {} }, { name: 'get_balagha_by_page', arguments: null }]) assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params })).status, 200);
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: null })).status, 200);
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' })).status, 200);
});
test('returns an empty list, not an error, when the book has nothing', async () => {
  const r = await call('get_balagha_by_ayah', { surah: 114, ayah: 6 });
  assert.equal(r.result.isError, false);
  assert.deepEqual(data(r).data, []);
});
test('rejects bad arguments', async () => {
  for (const args of [{ page: 0 }, { page: 605 }, { page: '5' }, {}]) assert.equal(data(await call('get_balagha_by_page', args)).success, false);
});
test('rejects unknown tools, including inherited property names', async () => {
  for (const name of ['nope', 'constructor']) assert.equal((await call(name, {})).error.code, -32602);
});
test('rejects malformed, oversized, foreign-origin and wrong-path requests', async () => {
  assert.equal((await post('{')).status, 400);
  assert.equal((await post('x'.repeat(70000))).status, 413);
  assert.equal((await post({ id: 1, method: 'ping' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(url.replace('/mcp', '/'))).status, 404);
  assert.equal((await fetch(url)).status, 405);
});
test('negotiates a protocol version and accepts notifications', async () => {
  const r = await (await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })).json();
  assert.equal(r.result.protocolVersion, '2025-06-18');
  assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
});
