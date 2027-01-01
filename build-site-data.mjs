// Writes site/data/book.json and site/fonts/* from balagha-offline.html, which already holds the structured book.
// Usage: node build-site-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync(new URL('./balagha-offline.html', import.meta.url), 'utf8');
const OPEN = '<script type="application/json" id="data">';
const from = html.indexOf(OPEN);
if (from < 0) throw new Error('balagha-offline.html has no data block');
const [sections, verses, quiz, surahs] = JSON.parse(html.slice(from + OPEN.length, html.indexOf('</script>', from)));
writeFileSync(new URL('./site/data/book.json', import.meta.url), JSON.stringify({ sections, verses, quiz, surahs }));

const FACE = /@font-face\{font-family:"([^"]+)";font-weight:(\d+);src:url\(data:font\/woff2;base64,([^)]+)\) format\("woff2"\);(unicode-range:([^;}]+);?)?\}/g;
const faces = [...html.matchAll(FACE)].map(([, family, weight, data, , range]) => {
  const subset = !range ? 'all' : range.startsWith('U+0000') ? 'latin' : 'arabic';
  const file = `${family.toLowerCase().replaceAll(' ', '-')}-${weight}-${subset}.woff2`;
  writeFileSync(new URL(`./site/fonts/${file}`, import.meta.url), Buffer.from(data, 'base64'));
  return `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(${file}) format("woff2");${range ? `unicode-range:${range};` : ''}}`;
});
if (!faces.length) throw new Error('no fonts found');
writeFileSync(new URL('./site/fonts/fonts.css', import.meta.url), `${faces.join('\n')}\n`);
console.log(`${sections.length} sections, ${verses.length} verses, ${quiz.length} questions, ${faces.length} fonts`);
