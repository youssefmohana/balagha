import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readFileSync } from "node:fs";

const books = ["balagha.json", "balagha-2.json"].map((f) => JSON.parse(readFileSync(new URL(`./data/${f}`, import.meta.url), "utf8")));
const { surahs } = books[0];
const titleOf = (book) => books[book - 1].meta.title;
const all = (key) => books.flatMap((b, i) => b[key].map((x) => ({ ...x, book: i + 1 })));
const records = all("records"), quiz = all("quiz"), pages = all("pages");

// ---- Arabic normalisation: drops diacritics, unifies hamza/alef forms.
const strip = (s) => s
  .replace(/[\u064b-\u065f\u06d6-\u06ed\u08d0-\u08ff\u0640۝۞*]/g, "")
  .replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
  .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "").replace(/\u0670/g, "")
  .replace(/ا+/g, "ا").replace(/[^\u0621-\u064a0-9a-zA-Z]/g, "");
// Uthmani spelling is indexed twice (dagger alef dropped / written), so modern spelling matches too.
const ayahKey = (s) => strip(s) + "|" + strip(s.replace(/[وى]\u0670/g, "ا").replace(/\u0670/g, "ا"));
const index = records.map((r) => ({
  r, ayah: ayahKey(r.ayah_text), label: strip(`${r.surah_name ?? r.ref} ${r.topic} ${r.device}`),
  body: strip(`${r.lead} ${r.explanation}`),
}));
const surahKeys = surahs.map((n) => strip(n).replace(/^ال/, ""));

const findSurah = (v) => {
  const s = String(v).trim().replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  if (/^\d+$/.test(s)) return +s >= 1 && +s <= 114 ? +s : null;
  const k = strip(s.replace(/^سورة\s+/, "")).replace(/^ال/, "");
  const i = surahKeys.indexOf(k);
  return i < 0 ? null : i + 1;
};
const fmt = (r) => [
  `### ${r.ref}`, r.surah ? `﴿${r.highlighted_text}﴾` : `«${r.highlighted_text}»`, `- الباب: ${r.chapter} > ${r.topic}`, `- الظاهرة: ${r.device}`,
  r.highlighted.length ? `- موضع الشاهد: ${r.highlighted.join("، ")}` : null,
  r.lead ? `- تمهيد المؤلف: ${r.lead}` : null, `- الشرح: ${r.explanation}`, `- المصدر: ${titleOf(r.book)}، ${books[r.book - 1].meta.author}، ص ${r.page}`,
].filter(Boolean).join("\n");
const text = (t) => ({ content: [{ type: "text", text: t }] });
const fail = (t) => ({ content: [{ type: "text", text: t }], isError: true });
const many = (rows, head, limit = 20, offset = 0) =>
  text(`${head} (${rows.length})\n\n${rows.slice(offset, offset + limit).map(fmt).join("\n\n")}` +
    (rows.length > offset + limit ? `\n\nالمعروض ${offset + 1}-${offset + limit}. للمزيد: offset=${offset + limit}` : ""));
const ro = { readOnlyHint: true, openWorldHint: false };
const inBook = (book) => (x) => !book || x.book === book;
const bookArg = z.number().int().min(1).max(books.length).optional().describe(`Which book: ${books.map((b, i) => `${i + 1} = ${b.meta.title}`).join(", ")}. Both when omitted.`);
const surahArg = z.union([z.number().int(), z.string()]).describe("Surah number 1-114 or Arabic name, e.g. 2 or البقرة");

const server = new McpServer({ name: "balagha-mcp", version: "1.1.0" }, {
  instructions: `Rhetoric (balagha) of Quran verses and hadiths from two books by ${books[0].meta.author}: ${books.map((b, i) => `${i + 1} «${b.meta.title}», ${b.records.length} entries`).join("; ")}. ` +
    "They cover only the passages the author cites; if one is missing, say so instead of guessing. Cite the book and page, since page numbers repeat between the books. Text between ** ** is the word the author highlighted.",
});

server.registerTool("get_ayah_balagha", {
  title: "بلاغة آية", annotations: ro,
  description: "Get every rhetorical device the books explain for an ayah (or ayah range).",
  inputSchema: { surah: surahArg, ayah: z.number().int().min(1), ayah_to: z.number().int().min(1).optional(), book: bookArg },
}, async ({ surah, ayah, ayah_to, book }) => {
  const s = findSurah(surah); if (!s) return fail(`سورة غير معروفة: ${surah}`);
  const end = Math.max(ayah, ayah_to ?? ayah);
  const rows = records.filter(inBook(book)).filter((r) => r.surah === s && r.ayah_from <= end && r.ayah_to >= ayah);
  if (rows.length) return many(rows, `شواهد ${surahs[s - 1]} ${ayah}${end > ayah ? "-" + end : ""}`);
  const near = [...new Set(records.filter(inBook(book)).filter((r) => r.surah === s).map((r) => r.ref))];
  return text(`${book ? "لم يتناول الكتاب" : "لم يتناول الكتابان"} هذه الآية. ${near.length ? "الوارد من السورة: " + near.join(" | ") : "ولا شاهد من هذه السورة."}`);
});

server.registerTool("get_surah_balagha", {
  title: "شواهد سورة", annotations: ro,
  description: "List all verses of a surah that the books analyse, with their devices and explanations.",
  inputSchema: { surah: surahArg, limit: z.number().int().min(1).max(50).default(20), offset: z.number().int().min(0).default(0), book: bookArg },
}, async ({ surah, limit, offset, book }) => {
  const s = findSurah(surah); if (!s) return fail(`سورة غير معروفة: ${surah}`);
  const rows = records.filter(inBook(book)).filter((r) => r.surah === s).sort((a, b) => a.ayah_from - b.ayah_from);
  return rows.length ? many(rows, `شواهد سورة ${surahs[s - 1]}`, limit, offset) : text(`لا شاهد من سورة ${surahs[s - 1]}.`);
});

server.registerTool("search_balagha", {
  title: "بحث", annotations: ro,
  description: "Search verse and hadith text, device names and explanations in Arabic. Diacritics and hamza forms are ignored.",
  inputSchema: { query: z.string().min(2), limit: z.number().int().min(1).max(30).default(10), offset: z.number().int().min(0).default(0), book: bookArg },
}, async ({ query, limit, offset, book }) => {
  const q = strip(query), words = query.split(/\s+/).map(strip).filter((w) => w.length > 1);
  if (!q) return fail("اكتب كلمة عربية للبحث.");
  const rows = index.filter((x) => inBook(book)(x.r)).map((x) => {
    let n = 0;
    if (x.ayah.includes(q)) n += 10; if (x.label.includes(q)) n += 8; if (x.body.includes(q)) n += 4;
    const hit = words.filter((w) => x.ayah.includes(w) || x.label.includes(w) || x.body.includes(w)).length;
    if (words.length && hit === words.length) n += 3 + words.filter((w) => x.label.includes(w)).length;
    return { n, r: x.r };
  }).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.r);
  return rows.length ? many(rows, `نتائج «${query}»`, limit, offset) : text(`لا نتائج لـ «${query}».`);
});

server.registerTool("list_devices", {
  title: "فهرس الظواهر", annotations: ro,
  description: "List chapters, topics and rhetorical devices with the number of passages for each, book by book.",
  inputSchema: { topic: z.string().optional().describe("Optional filter by chapter or topic, e.g. الاستعارة"), book: bookArg },
}, async ({ topic, book }) => {
  const k = topic ? strip(topic) : "", tree = new Map();
  for (const r of records.filter(inBook(book))) {
    if (k && !strip(r.chapter + r.topic).includes(k)) continue;
    const t = `${titleOf(r.book)}: ${r.chapter} > ${r.topic}`; if (!tree.has(t)) tree.set(t, new Map());
    tree.get(t).set(r.device, (tree.get(t).get(r.device) ?? 0) + 1);
  }
  if (!tree.size) return text(`لا يوجد باب باسم «${topic}».`);
  return text([...tree].map(([t, m]) => `## ${t}\n${[...m].map(([d, n]) => `- ${d}: ${n}`).join("\n")}`).join("\n\n"));
});

server.registerTool("get_device", {
  title: "ظاهرة بلاغية", annotations: ro,
  description: "Get the author's explanation and all examples of a rhetorical device or topic, e.g. الالتفات, استعارة مكنية, التنكير.",
  inputSchema: { device: z.string().min(2), limit: z.number().int().min(1).max(50).default(15), offset: z.number().int().min(0).default(0), book: bookArg },
}, async ({ device, limit, offset, book }) => {
  const w = device.split(/\s+/).map((x) => strip(x).replace(/^ال/, "")).filter((x) => x.length > 1);
  const rows = w.length ? index.filter((x) => inBook(book)(x.r) && w.every((y) => x.label.includes(y))).map((x) => x.r) : [];
  return rows.length ? many(rows, device, limit, offset) : text(`لا توجد ظاهرة باسم «${device}». استخدم list_devices أو search_balagha.`);
});

server.registerTool("get_book_page", {
  title: "نص صفحة", annotations: ro,
  description: `Get the full text of 1 to 5 consecutive pages of a book: ${books.map((b, i) => `book ${i + 1} has pages 1-${b.pages.length}`).join(", ")}. Book 1 when omitted.`,
  inputSchema: { page: z.number().int().min(1).max(Math.max(...pages.map((p) => p.page))), count: z.number().int().min(1).max(5).default(1), book: bookArg.default(1).describe("Which book, 1 or 2") },
}, async ({ page, count, book }) => {
  const rows = pages.filter((p) => p.book === book && p.page >= page && p.page < page + count);
  return rows.length ? text(rows.map((p) => `## ص ${p.page}\n${p.text}`).join("\n\n")) : text("لا يوجد نص في هذه الصفحة.");
});

server.registerTool("get_quiz", {
  title: "تدريبات", annotations: ro,
  description: "Get the multiple-choice exercises of the books. Answers are derived from the text, since the books have no answer key.",
  inputSchema: { chapter: z.string().optional(), count: z.number().int().min(1).max(50).default(5), show_answers: z.boolean().default(true), book: bookArg },
}, async ({ chapter, count, show_answers, book }) => {
  const k = chapter ? strip(chapter) : "";
  const rows = quiz.filter(inBook(book)).filter((q) => !k || strip(q.chapter).includes(k)).sort(() => Math.random() - 0.5).slice(0, count);
  if (!rows.length) return text(`لا توجد تدريبات لفصل «${chapter}». الفصول: ${[...new Set(quiz.filter(inBook(book)).map((q) => q.chapter))].join("، ")}`);
  return text(rows.map((q) => `**${q.id}. ${q.question}**\n${q.options.map((o, i) => `${"أبجد"[i]}) ${o}`).join("\n")}` +
    (show_answers ? `\nالإجابة: ${q.answer} (الشرح: ${titleOf(q.book)}، ص ${q.explanation_page})` : "")).join("\n\n"));
});

await server.connect(new StdioServerTransport());
