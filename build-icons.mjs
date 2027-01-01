// Writes the logo SVGs. PNG icons are rendered from site/icons/app.svg with a headless browser (see README).
import { writeFileSync } from 'node:fs';
const BA = 'M108 18C113 50 106 74 84 74C73 74 65 75 60 80C55 75 47 74 36 74C12 74 5 54 13 30L27 35C23 50 26 59 38 59C48 59 55 61 60 65C65 61 72 59 82 59C95 59 97 46 93 23Z';
const star = (x, y, r) => {
  const pts = Array.from({ length: 16 }, (_, i) => {
    const R = i % 2 ? r * 0.765 : r, a = (Math.PI * i) / 8 - Math.PI / 2;
    return `${i ? 'L' : 'M'}${(x + R * Math.cos(a)).toFixed(1)} ${(y + R * Math.sin(a)).toFixed(1)}`;
  }).join('');
  const h = +(r * 0.3).toFixed(1);
  return `${pts}ZM${x - h} ${y}a${h} ${h} 0 1 0 ${2 * h} 0a${h} ${h} 0 1 0 ${-2 * h} 0Z`;
};
const STAR = star(60, 102, 18);
const art = (ink, dot) => `<path fill="${ink}" d="${BA}"/><path fill="${dot}" fill-rule="evenodd" d="${STAR}"/>`;
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="فصول في البلاغة القرآنية">${body}</svg>\n`;
const save = (name, text) => writeFileSync(new URL(`./site/icons/${name}`, import.meta.url), text);
save('logo.svg', svg(art('#17348f', '#c62f1a')));
save('logo-light.svg', svg(art('#ffffff', '#ff8a6b')));
save('app.svg', svg(`<rect width="120" height="120" fill="#17348f"/><g transform="translate(60 60) scale(.66) translate(-60 -68)">${art('#ffffff', '#ff8a6b')}</g>`));
