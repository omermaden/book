# Validation record

Date: 2026-12-04. Tested on Windows with Node.js 24.18.1, npm 11.16.0, Vitest 5.1.2, Playwright 1.65.2, and its bundled Chromium 159.

## Automated checks

`npm run check` completed successfully:

- **20 unit tests:** versioned backup validation; Unicode round-trip; empty libraries; corrupt/inaccessible storage; quota failures; import copies; duplicate IDs and input bounds; XML escaping; EPUB packaging/order; PDF text wrapping, pagination, and unsupported-glyph rejection.
- **Production compilation:** TypeScript checking and Vite build passed.
- **10 Chromium tests against the production bundle:** writing and reordering; reload persistence; backup/import; actual PDF/EPUB/SVG downloads; corrupt-data recovery; quota-error backups; cross-tab conflict protection; invalid import preservation; Turkish UI and a 390-pixel mobile layout; feature disclosure and modal keyboard handling; confirmed deletion and empty-library persistence; literal markup safety and unsupported PDF characters.

`npm run format:check` passed. Installing the final dependency set reported **0 known vulnerabilities**. This is an advisory-database snapshot, not a comprehensive security audit.

Vite reports a non-fatal size warning for the approximately 717 kB minified fontkit module. It is loaded on demand for PDF export, separately from the initial editor bundle. No build error is suppressed.

## Independent publishing validation

The actual files downloaded by Chromium were checked independently:

- **EPUBCheck 5.3.0**, EPUB 3.3 rules: **0 fatal errors, 0 errors, 0 warnings, 0 infos** for the sample EPUB. The ZIP mimetype placement, package, navigation, cover, and chapters were also checked in unit tests.
- **PyMuPDF** opened the four-page sample PDF and extracted the exact text `İstanbul’da güzel bir öğle.`. This verifies Turkish character preservation beyond merely checking a PDF header. The cover and first chapter were rendered to images and visually inspected.
- Desktop and mobile screenshots were visually inspected. The mobile browser test also checks for document-level horizontal overflow.

To repeat the optional EPUB conformance check after running the browser suite, download [EPUBCheck](https://www.w3.org/publishing/epubcheck/) separately, then run:

```sh
java -jar /path/to/epubcheck.jar test-results/sample.epub
```

The browser suite recreates `test-results/sample.pdf` and `test-results/sample.epub`. They are synthetic examples and are ignored by Git. External validation tools are not runtime application dependencies.

## Scope and remaining limits

- Tests use synthetic manuscripts and isolated browser storage. No personal manuscripts, credentials, or API keys are included.
- Chromium was actually run. Mobile checks use viewport emulation, not a physical phone. Firefox, Safari, physical devices, commercial ebook readers, print services, and very large manuscripts were not certified.
- There is no AI writing, AI cover generation, automatic translation, rich-text editor, cloud sync, or collaboration in this release. Available cover generation is template-based SVG/PDF artwork.
- Unsupported PDF characters and complex scripts return explicit errors. EPUB keeps Unicode, with final appearance determined by the reader.
- A GitHub Actions workflow is provided. Its hosted result must be checked separately from these local results; this file does not assert a hosted run passed.
- A production bundle was built and tested locally. No public hosting deployment is claimed.
