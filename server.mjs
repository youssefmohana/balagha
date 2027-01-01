// Balagha MCP server: stateless Streamable HTTP, JSON responses, read-only data.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const books = (process.env.BALAGHA_DATA ? [process.env.BALAGHA_DATA] : ['./balagha-data.json', './balagha-data-2.json']).map(load);
const records = books.flatMap((b) => b.records.filter((r) => r.surah).map((r) => ({ ...r, book: b.meta.title }))); // a hadith has no surah
const pageStarts = load('./page-starts.json');
const { author, affiliation } = books[0].meta;
const SOURCE = `${books.map((b) => b.meta.title).join('، ')}، ${author}، ${affiliation}`;
const MAX_BODY = 64 * 1024;
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26'];

const order = (surah, ayah) => surah * 1000 + ayah;
const starts = Array.from({ length: 604 }, (_, i) => order(...pageStarts[i + 1].split(':').map(Number)));

const byAyah = new Map();
for (const r of records)
  for (let a = r.ayah_from; a <= r.ayah_to; a++) byAyah.set(order(r.surah, a), [...(byAyah.get(order(r.surah, a)) ?? []), r]);

const atom = (r, surah, ayah) => ({
  verseKey: `${surah}:${ayah}`, device: r.device,
  // The book's own range: a record can span several ayahs, and its phrase may lie in a neighbouring one.
  passageRef: r.ayah_from === r.ayah_to ? `${r.surah}:${r.ayah_from}` : `${r.surah}:${r.ayah_from}-${r.ayah_to}`,
  originalArabic: r.highlighted.length ? r.highlighted.join('\n') : r.ayah_text, // one phrase per line, no added punctuation
  kidFriendly: null, explanation: r.explanation, example: r.ayah_text, sourcePage: r.page, sourceBook: r.book,
});
const ok = (data) => ({ success: true, data, error: null, source: SOURCE });

const integer = (minimum, maximum) => ({ type: 'integer', minimum, maximum });
const TOOLS = {
  get_balagha_by_ayah: {
    description: 'Balagha atoms recorded for one ayah in both books. An empty list means they record none.',
    properties: { surah: integer(1, 114), ayah: integer(1, 286) },
    run: ({ surah, ayah }) => ok((byAyah.get(order(surah, ayah)) ?? []).map((r) => atom(r, surah, ayah))),
  },
  get_balagha_by_page: {
    description: 'Ayahs on a Mushaf page (1-604) that have balagha atoms, with counts.',
    properties: { page: integer(1, 604) },
    run: ({ page }) => ok([...byAyah].filter(([k]) => k >= starts[page - 1] && k < (starts[page] ?? Infinity))
      .sort(([a], [b]) => a - b).map(([k, rs]) => ({ surah: Math.floor(k / 1000), ayah: k % 1000, deviceCount: rs.length }))),
  },
};

const callTool = (params) => {
  const { name, arguments: args } = params ?? {};
  const tool = typeof name === 'string' && Object.hasOwn(TOOLS, name) ? TOOLS[name] : null;
  if (!tool) return { error: { code: -32602, message: 'Unknown tool' } };
  const bad = Object.entries(tool.properties).find(([k, p]) => !Number.isInteger(args?.[k]) || args[k] < p.minimum || args[k] > p.maximum);
  const payload = bad ? { success: false, data: null, error: `${bad[0]} must be an integer from ${bad[1].minimum} to ${bad[1].maximum}`, source: SOURCE } : tool.run(args);
  return { result: { content: [{ type: 'text', text: JSON.stringify(payload) }], isError: !payload.success } };
};

const handle = ({ method, params }) => {
  switch (method) {
    case 'initialize': return { result: { protocolVersion: PROTOCOLS.includes(params?.protocolVersion) ? params.protocolVersion : PROTOCOLS[0], capabilities: { tools: {} }, serverInfo: { name: 'balagha-mcp', version: '1.0.0' } } };
    case 'ping': return { result: {} };
    case 'tools/list': return { result: { tools: Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description, inputSchema: { type: 'object', properties: t.properties, required: Object.keys(t.properties), additionalProperties: false } })) } };
    case 'tools/call': return callTool(params);
    default: return { error: { code: -32601, message: 'Method not found' } };
  }
};

const readBody = async (req) => {
  let body = '';
  for await (const chunk of req.setEncoding('utf8')) { body += chunk; if (body.length > MAX_BODY) throw new RangeError('too large'); }
  return JSON.parse(body);
};
const loopbackOrigin = (o) => { try { return ['localhost', '127.0.0.1'].includes(new URL(o).hostname); } catch { return false; } };

const respond = async (req, send) => {
  if (req.headers.origin && !loopbackOrigin(req.headers.origin)) return send(403); // DNS-rebinding protection
  if (req.url.split('?')[0] !== '/mcp') return send(404);
  if (req.method !== 'POST') return send(405);
  let msg;
  try { msg = await readBody(req); } catch (e) {
    return send(e instanceof RangeError ? 413 : 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
  }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return send(400, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } });
  if (msg.id === undefined) return send(202);
  return send(200, { jsonrpc: '2.0', id: msg.id, ...handle(msg) });
};

const server = createServer((req, res) => {
  const send = (status, body) => { res.writeHead(status, body ? { 'content-type': 'application/json; charset=utf-8' } : {}); res.end(body && JSON.stringify(body)); };
  respond(req, send).catch((error) => { // one bad request must never stop the server
    console.error('request failed:', error);
    if (!res.headersSent) send(500, { jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Internal error' } });
  });
});
server.listen(Number(process.env.PORT ?? 8787), process.env.HOST ?? '127.0.0.1', () => console.log(`balagha-mcp listening on http://127.0.0.1:${server.address().port}/mcp`));
