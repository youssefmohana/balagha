<p align="center"><img src="site/icons/logo.svg" width="128" alt="Logo: the letter ba drawn as an open book, its dot an eight-pointed star"></p>
<h1 align="center">فصول في البلاغة القرآنية</h1>
<p align="center">النسخة التفاعلية من كتاب د. حسام محمد أيوب، جامعة الشرقية، سلطنة عمان</p>

The interactive edition of *Fusul fi al-Balagha al-Quraniyya* (Chapters in Quranic Rhetoric) by Dr. Hussam Muhammad Ayyub. It has two parts:

- **The book** (`site/`): a website for readers. Plain files, no build step, works offline after the first visit.
- **The MCP server** (`mcp/`): lets Claude or any other MCP client look up the book's 219 analysed passages and cite the page.

## The book

| Feature | What it does |
|---|---|
| القراءة | The author's 170 pages, each once and in order with its printed number, one at a time with a page-turning animation (swipe, touchpad or arrow keys), jump to page, font size, and a study mode that hides the explanations |
| موضع الشاهد | Find the word that carries the rhetorical device in a verse |
| السور | All 114 surahs, shaded by how often the author cites them |
| الشواهد | 219 passages, searchable and filterable by topic. Modern spelling without diacritics finds Uthmani text |
| التدرّب | 204 flashcards with spaced repetition, and the book's 46 exercises |
| دفتري | Saved verses with the reader's notes, downloadable as a text file |
| Everywhere | Search (`Ctrl+K` or `/`), recitation, copy with citation, share a verse, resume at the same paragraph, light and dark modes, help (`?`), links to any verse or page |
| Any verse | Press its text to open it: the verse, the author's explanation, recitation, your note, other devices in the same ayah, exercises on it and similar verses |

Bookmarks, notes and progress stay in the reader's browser. Nothing is collected. Playing a recitation loads audio from everyayah.com.

Links you can share: `#page/93` (printed page), `#surah/55`, `#v/216` (one passage), `#read/6` (section).

### Run it locally

```sh
npx serve site
```

Opening `index.html` directly from disk does not work, because browsers block module scripts there. For a single file that opens without a server, use `balagha-offline.html`.

### Put it online

**GitHub Pages:** push this repository to GitHub with `main` as the branch, then choose Settings > Pages > Source: GitHub Actions. `.github/workflows/pages.yml` runs the tests and publishes on every push.

**Netlify, Cloudflare Pages or Vercel:** set the publish directory to `site` and leave the build command empty.

**Any web host:** upload the contents of `site/`. Use HTTPS, which offline reading needs, and serve `.mjs` files as `text/javascript`.

## Use the book with an LLM (MCP)

[MCP](https://modelcontextprotocol.io) lets an AI assistant call tools. With this server connected, the assistant answers from the book and cites the page instead of relying on memory.

### Connect it

You need Node 18 or newer. There is nothing to install: clone the repository and use the full path to `mcp/server/index.js`.

**Claude Desktop:** open `balagha-mcp.mcpb`. No clone or configuration needed.

**Claude Code:**

```sh
claude mcp add balagha -- node /full/path/to/balagha/mcp/server/index.js
```

**Cursor, Windsurf and other clients with an `mcpServers` config file:**

```json
{
  "mcpServers": {
    "balagha": {
      "command": "node",
      "args": ["/full/path/to/balagha/mcp/server/index.js"]
    }
  }
}
```

**VS Code** (`.vscode/mcp.json`):

```json
{
  "servers": {
    "balagha": {
      "type": "stdio",
      "command": "node",
      "args": ["/full/path/to/balagha/mcp/server/index.js"]
    }
  }
}
```

On Windows, write paths in JSON with forward slashes or doubled backslashes.

### Tools

All tools are read-only and return Arabic text with page references.

| Tool | Arguments | Returns |
|---|---|---|
| `get_ayah_balagha` | `surah` (number or Arabic name), `ayah`, `ayah_to?` | Every device the book explains for an ayah or range |
| `get_surah_balagha` | `surah`, `limit?`, `offset?` | All cited passages in a surah |
| `search_balagha` | `query`, `limit?`, `offset?` | Matches in verses, devices and explanations |
| `list_devices` | `topic?` | Chapters, topics and devices with counts |
| `get_device` | `device`, `limit?`, `offset?` | A device's explanations and examples |
| `get_book_page` | `page` (1-170), `count?` (1-5) | Full text of the page |
| `get_quiz` | `chapter?`, `count?`, `show_answers?` | The book's exercises |

### Try asking

- ما البلاغة في الآية ٢٦ من سورة الرحمن؟ اذكر رقم الصفحة.
- اشرح الالتفات بثلاثة أمثلة من الكتاب.
- اختبرني في خمسة أسئلة من فصل البديع من غير أن تعرض الإجابات.

### Use it from your own code

```js
// npm install @modelcontextprotocol/sdk
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const client = new Client({ name: 'my-app', version: '1.0.0' });
await client.connect(new StdioClientTransport({ command: 'node', args: ['mcp/server/index.js'] }));
const result = await client.callTool({ name: 'get_ayah_balagha', arguments: { surah: 55, ayah: 26 } });
console.log(result.content[0].text);
await client.close();
```

### HTTP server

`server.mjs` is a smaller server for apps that need JSON over HTTP. It has no dependencies and needs Node 20 or newer.

```sh
npm start   # http://127.0.0.1:8787/mcp, change with PORT and HOST
```

| Tool | Arguments | Returns |
|---|---|---|
| `get_balagha_by_ayah` | `surah`, `ayah` | JSON records for one ayah |
| `get_balagha_by_page` | `page` (Mushaf page, 1-604) | Ayahs on that page that have records |

It has no authentication or rate limit, and it refuses browser requests from other sites. Put it behind a reverse proxy that adds both before exposing it.

### Limits to tell your users about

- The server covers only the passages the author cites. For any other verse it says so, and the assistant should too.
- The book has no answer key. Quiz answers were derived from the author's explanations.

## The data

`balagha-data.json` holds `records` (219 passages), `quiz` (46), `pages` (text by printed page) and `surahs`. One record:

```json
{
  "surah": 31, "ayah_from": 7, "ayah_to": 7, "ref": "لقمان: ٧",
  "ayah_text": "…", "highlighted": [],
  "chapter": "الصورة البيانية", "topic": "التشبيه", "device": "تشبيه مرسل",
  "lead": "…", "explanation": "…", "page": 93
}
```

`highlighted` lists the words the author coloured, and is empty where there are none. The same data is in `balagha-data.xlsx`, and the text in `balagha-book.md`.

## Development

```sh
npm test    # Node 24: site logic, both MCP servers, and that all copies of the data match
```

| File | Purpose |
|---|---|
| `build-site-data.mjs` | Rebuilds `site/data` and `site/fonts` from `balagha-offline.html` |
| `build-icons.mjs` | Draws the logo SVGs. The PNG icons are `site/icons/app.svg` exported at 192 and 512 px |
| `build-app-data.mjs` | Writes the data file for the separate Quran reader app: `node build-app-data.mjs "<app folder>/assets/balagha/balagha.json"`, then in the app folder run its tests and `.harness/run.sh lock` |
| `build-page-map.mjs` | Rebuilds `page-starts.json`, the first ayah of each Mushaf page |
| `mcp/src/index.js` | MCP server source. Rebuild inside `mcp/`: `npm install && npx esbuild src/index.js --bundle --platform=node --format=esm --outfile=server/index.js` |

If you change `balagha-data.json`, copy it to `mcp/server/data/balagha.json` too. When you change files in `site/`, raise the `CACHE` number in `site/sw.js`.

## Rights

The text of the book belongs to Dr. Hussam Muhammad Ayyub. All rights reserved. Published with his permission. Ask him before reusing the text or data elsewhere.

Quran text: Hafs, Uthmani script, from [quran.ws](https://quran.ws) (CC BY 4.0). Recitation: Mahmoud Khalil al-Husary, from [everyayah.com](https://everyayah.com). Fonts: Amiri Quran, Alexandria and Noto Naskh Arabic (SIL Open Font License).
