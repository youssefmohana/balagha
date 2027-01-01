// Writes the data file the Quran reader app is built with.
// Usage: node build-app-data.mjs <app folder>/assets/balagha/balagha.json
import { readFileSync, writeFileSync } from 'node:fs';

const [output] = process.argv.slice(2);
if (!output) { console.error('usage: node build-app-data.mjs <output file>'); process.exit(64); }
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const { records, meta } = read('./balagha-data.json');
const starts = read('./page-starts.json');

// Texts are copied verbatim; highlighted phrases are put one per line.
writeFileSync(output, `${JSON.stringify({
  source: `${meta.title}، ${meta.author}، ${meta.affiliation}`,
  pageStarts: Array.from({ length: 604 }, (_, i) => starts[i + 1]),
  records: records.map((r) => ({
    surah: r.surah, from: r.ayah_from, to: r.ayah_to, device: r.device,
    originalArabic: r.highlighted.length ? r.highlighted.join('\n') : r.ayah_text,
    explanation: r.explanation, example: r.ayah_text, sourcePage: r.page,
  })),
}, null, 1)}\n`);
