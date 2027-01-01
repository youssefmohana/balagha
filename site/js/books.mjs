// The books of the site. The address says which one is open: ?book=2, and the first book without it.
export const BOOKS = [
  { query: '', file: 'data/book.json', key: 'balagha-site', title: 'فصول في البلاغة القرآنية', cover: ['فصول', 'في البلاغة القرآنية'], about: '١٧٠ صفحة، ٢١٩ شاهدا قرآنيا', demo: 216 },
  { query: '?book=2', file: 'data/book2.json', key: 'balagha-site-2', title: 'بلاغة القرآن والحديث', cover: ['بلاغة القرآن', 'والحديث'], about: '١١٢ صفحة، ٢٨٩ شاهدا قرآنيا و٤٥ نصا نبويا', demo: 143 },
];
export const BOOK = new URLSearchParams(globalThis.location?.search).get('book') === '2' ? BOOKS[1] : BOOKS[0];
