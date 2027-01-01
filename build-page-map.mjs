// One-off: writes page-starts.json (first ayah of each Mushaf page) from the AlQuran Cloud metadata,
// then cross-checks a spread of pages against fetch_quran_metadata on mcp.quran.ai (limited to 15 calls, then one per 4 s).
import { writeFileSync } from 'node:fs';
const PAGES = 604;
const SAMPLE = [50, 106, 187, 221, 293, 350, 418, 477, 532, 582, 597, 603, 604];
const meta = await (await fetch('https://api.alquran.cloud/v1/meta', { signal: AbortSignal.timeout(25000) })).json();
const refs = meta.data.pages.references;
if (refs.length !== PAGES) throw new Error(`expected ${PAGES} pages, got ${refs.length}`);
const starts = Object.fromEntries(refs.map((r, i) => [i + 1, `${r.surah}:${r.ayah}`]));
const order = (k) => { const [s, a] = k.split(':').map(Number); return s * 1000 + a; };
for (let p = 2; p <= PAGES; p++) if (order(starts[p]) <= order(starts[p - 1])) throw new Error(`page ${p} is out of order`);

const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
const rpc = async (body) => {
  const r = await fetch('https://mcp.quran.ai', { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', ...body }), signal: AbortSignal.timeout(25000) });
  const s = r.headers.get('mcp-session-id'); if (s) headers['mcp-session-id'] = s;
  const t = await r.text();
  return t ? JSON.parse(t.match(/^data: ?(.*)$/m)?.[1] ?? t) : null;
};
await rpc({ id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'page-map', version: '1' } } });
await rpc({ method: 'notifications/initialized' });
let checked = 0;
for (const page of SAMPLE) {
  for (;;) {
    const { result } = await rpc({ id: page, method: 'tools/call', params: { name: 'fetch_quran_metadata', arguments: { page } } });
    const text = result.content[0].text;
    if (text.startsWith('[rate_limited]')) { await new Promise((ok) => setTimeout(ok, 4100)); continue; }
    if (result.isError) throw new Error(text);
    const want = JSON.parse(text).ayah.start_verse_key;
    if (want !== starts[page]) throw new Error(`page ${page}: quran.ai ${want}, AlQuran Cloud ${starts[page]}`);
    checked++; break;
  }
}
writeFileSync(new URL('./page-starts.json', import.meta.url), JSON.stringify(starts));
console.log(`${PAGES} pages written, ${checked} cross-checked`);
