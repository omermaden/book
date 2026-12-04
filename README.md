# Book

**A quiet, local-first workspace for writing and publishing books.**

Book is a working, MIT-licensed MVP: organize a manuscript into chapters, write in a distraction-free plain-text editor, save on your device, and download actual PDF and EPUB files. No account, backend, AI subscription, or API key is needed.

![Book writing workspace](docs/workspace.png)

## Run locally

Install **Node.js 24 LTS** (recommended), then:

```sh
git clone https://github.com/omermaden/book.git
cd book
npm ci
npm run dev
```

Open the localhost URL printed by Vite (normally `http://127.0.0.1:5173`). Use the same hostname and port each time to access the same browser storage. Do not open `index.html` directly.

```sh
npm run build        # TypeScript checks + static production bundle in dist/
npm run preview      # Serve the production bundle locally
```

No environment variables are required. Package installation requires internet access. At runtime all manuscript processing, including exports, happens in the browser. Fonts are bundled and served by the app; there are no remote fonts, analytics, or AI requests.

## What works today

| Capability        | MVP behavior                                                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Books             | Create multiple books; edit title, subtitle, author, and language; delete with confirmation.                                              |
| Chapters          | Add, rename, reorder, and delete chapters. Every book retains at least one chapter.                                                       |
| Writing           | Plain-text editor, paragraph reading view, whitespace-based word count, estimated reading time. Literal markup is displayed as text.      |
| Local persistence | Debounced browser `localStorage` autosave, manual save, Ctrl/Cmd+S, visible failure status, cross-tab conflict protection.                |
| Portable backups  | Download the whole library as versioned JSON; import validated backups as new copies without replacing existing books.                    |
| PDF               | Download a paginated A5 PDF with a cover, embedded Noto Sans font, author/title metadata, chapter headings, and page numbers.             |
| EPUB              | Download an EPUB 3 publication with cover artwork, metadata, navigation, ordered chapters, and escaped XHTML text.                        |
| Cover templates   | Three color themes with typographic artwork; included in PDF/EPUB. Download a standalone SVG cover. This is template-based design.        |
| Languages         | English and Turkish UI, saved interface preference, Unicode manuscript text, book-language metadata. This does **not** translate writing. |
| Responsive UI     | Desktop manuscript workspace and a stacked mobile layout; labeled form controls, keyboard-accessible actions, modal focus handling.       |

## Write, save, and publish

1. Start with **New book**, or replace the clearly editable sample manuscript.
2. Set book metadata in the right panel. Choose the language of the manuscript independently of the interface language.
3. Add chapters in the left panel. Use the arrows above the editor to reorder the selected chapter.
4. Write plain text. Separate paragraphs with a blank line. Use **Read** to preview; there is no Markdown or rich-text parser.
5. Wait for **Saved on this device**. Use **Back up library** regularly and keep the JSON file somewhere safe.
6. Use **Export book** for PDF, EPUB, or SVG cover. Check the result in your preferred reader before publication.

## Data safety and limits

- Books are stored under `book-workspace.v1` in this browser's storage for the current origin. Nothing is uploaded. Storage is **not encrypted**. Anyone with access to your browser profile may read it.
- Browser storage is not a durable backup. Clearing site data, using another browser/profile/port, private browsing, or device loss can remove or hide manuscripts. Production preview uses a different port from development and therefore has separate storage.
- If storage is full or unavailable, the UI says **Not saved** and continues to offer JSON downloads. It never reports a failed write as saved.
- If stored data is corrupt, autosave pauses and leaves it untouched. Download the original data before explicitly resetting it. Importing a valid backup does not silently erase the corrupt original.
- Another tab's changes pause autosave in the current tab. Back up your unsaved edits before reloading. This is conflict detection, not collaboration or a transactional database; do not actively edit the same library in multiple tabs.
- The library and its backups are schema-validated and limited to 10 MiB, 100 books, and 200 chapters per book. Titles/authors: 200 characters; subtitles: 300; chapter text: 1,000,000. Changes beyond these bounds are rejected with an error. Browser storage quotas can be lower; if a save fails, download a backup and reduce the library size.
- Imported books get fresh IDs. Importing a backup twice intentionally creates two copies. Invalid imports leave the current library untouched.
- Delete actions require confirmation and have no recycle bin. Text editing uses the browser's normal undo behavior; there is no revision history.
- Word counts use whitespace separation, so counts are approximate for languages without spaces.

### Export boundaries

PDF supports the embedded font's Latin (including Turkish), Greek, and Cyrillic characters. Unsupported glyphs (for example emoji or CJK) produce an explicit export error instead of empty boxes. Complex-script shaping and right-to-left PDF layout are not implemented; use EPUB for these manuscripts. EPUB preserves Unicode text with automatic direction, but rendering depends on the reader and its installed fonts.

The PDF and EPUB layouts are intentionally simple. They are not identical to the browser editor or to each other. There is no print-press layout engine, inline imagery, table support, rich formatting, or custom font upload. For complex print projects, use dedicated typesetting software. Very long metadata is wrapped in exported covers; the small in-app cover preview may truncate it.

## AI and future features: explicit status

| Feature                             | Status                                                                                               |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------- |
| AI-assisted writing                 | **Not implemented.** No provider integration, prompts, endpoint, or generation controls are shipped. |
| AI cover generation                 | **Not implemented.** Available covers are deterministic typography templates.                        |
| Automatic translation               | **Not implemented.** Interface localization and manuscript language metadata are implemented.        |
| Cloud sync, accounts, collaboration | **Not implemented.** This release is local-first and single-user.                                    |

AI can be added later through a separately secured backend with explicit user consent before manuscript text leaves the device. Never put provider secrets in browser code or `VITE_*` variables: these are public in a client bundle. No API key should be needed or entered for this MVP.

## Tests

```sh
npm test                         # Data validation, persistence, export structure and pagination
npx playwright install chromium # One-time browser installation
npm run test:e2e                 # Actual Chromium editing, reload, backup, export and failure paths
npm run check                   # Unit tests + production build + browser tests
npm audit                       # Dependency advisory check (requires network)
```

The browser suite builds the production bundle and starts and stops its own local preview server. It writes temporary files to ignored `test-results/`. Tests use isolated sample libraries, not personal manuscripts. CI runs tests and production compilation on Node.js 24.

See [validation notes](docs/VALIDATION.md) for independently checked PDF text and EPUB conformance, and the limits of that validation.

## Architecture

React + TypeScript + Vite keep the editor deployable as a static app. `fflate` packages EPUB resources. `pdf-lib` and `@pdf-lib/fontkit` generate PDFs entirely in the browser and load on demand when PDF export is used.

```text
src/model.ts       Versioned model, validation, persistence, import merging
src/export.ts      XML escaping, cover artwork, EPUB packaging, PDF pagination
src/App.tsx        Writing workspace and safe storage/export interactions
src/i18n.ts        English/Turkish interface strings
src/styles.css     Responsive workspace styles
tests/unit/        Data and publishing tests
tests/e2e/         Chromium workflow and failure-path tests
public/fonts/      Noto Sans + SIL Open Font License
```

Serve `dist/` from a static HTTPS host for deployment. There is no server API or authentication. For a subdirectory deployment (such as GitHub Pages), build with `npm run build -- --base=/book/`. Hosting is not configured or published by this repository. This MVP is not an offline-installable PWA; after the app has loaded, editing does not need an external service, but reloading and PDF export still need access to its static files.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Code is licensed under the [MIT License](LICENSE). Bundled Noto Sans uses the [SIL Open Font License](public/fonts/OFL.txt); see [third-party notices](THIRD_PARTY_NOTICES.md). No affiliation with, funding from, or endorsement by an AI provider is implied.
