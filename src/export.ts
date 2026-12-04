import { strToU8, zipSync } from 'fflate';
import type { PDFFont } from 'pdf-lib';
import { parseLibrary, themes, type Book } from './model';

export function escapeXml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!,
  );
}
export function paragraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .filter((p) => p.trim());
}
function validBook(book: Book): void {
  parseLibrary(JSON.stringify({ version: 1, books: [book] }));
}
function shortLines(text: string, width: number): string[] {
  const chars = [...text];
  const lines: string[] = [];
  while (chars.length) {
    let end = Math.min(width, chars.length);
    if (end < chars.length) {
      const space = chars.slice(0, end).lastIndexOf(' ');
      if (space > width / 2) end = space;
    }
    lines.push(chars.splice(0, end).join('').trim());
    while (chars[0] === ' ') chars.shift();
  }
  return lines.length ? lines : ['Untitled book'];
}

export function coverSvg(book: Book): string {
  const theme = themes[book.coverTheme];
  const title = shortLines(book.title || 'Untitled book', 23);
  const subtitle = shortLines(book.subtitle, 38);
  const author = shortLines(book.author, 40);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1800" viewBox="0 0 1200 1800">
  <rect width="1200" height="1800" fill="${theme.background}"/>
  <rect x="65" y="65" width="1070" height="1670" rx="535" fill="none" stroke="${theme.accent}" stroke-width="2"/>
  <circle cx="600" cy="1240" r="280" fill="none" stroke="${theme.accent}" stroke-width="2"/>
  <circle cx="600" cy="1240" r="235" fill="none" stroke="${theme.accent}" stroke-width="2"/>
  <path d="M130 1400 Q600 990 1070 1400 M130 1450 Q600 1040 1070 1450 M130 1500 Q600 1090 1070 1500" fill="none" stroke="${theme.accent}" stroke-width="2"/>
  <g text-anchor="middle" fill="${theme.foreground}" font-family="Georgia, serif">
  <text font-size="76">${title.map((line, i) => `<tspan x="600" y="${300 + i * 90}">${escapeXml(line)}</tspan>`).join('')}</text>
  <text font-size="28">${subtitle.map((line, i) => `<tspan x="600" y="${Math.max(650, 350 + title.length * 90) + i * 40}">${escapeXml(line)}</tspan>`).join('')}</text>
  <text font-size="30">${author.map((line, i) => `<tspan x="600" y="${1600 + i * 36}">${escapeXml(line)}</tspan>`).join('')}</text>
  </g></svg>`;
}

export function exportEpub(book: Book): Uint8Array {
  validBook(book);
  const xml = escapeXml;
  const title = book.title || 'Untitled book';
  const lang = xml(book.language);
  const xhtml = (name: string, body: string) =>
    `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}"><head><title>${xml(name)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body dir="auto">${body}</body></html>`;
  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(
      '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    ),
  };
  files['EPUB/style.css'] = strToU8(
    'body{font-family:serif;line-height:1.65;margin:5%;}h1{line-height:1.2;break-after:avoid;}p{white-space:pre-wrap;overflow-wrap:anywhere;}img{max-width:100%;max-height:95vh;} .cover{text-align:center;margin:0;}',
  );
  files['EPUB/cover.svg'] = strToU8(coverSvg(book));
  files['EPUB/cover.xhtml'] = strToU8(
    xhtml(
      title,
      `<section class="cover" epub:type="cover"><img src="cover.svg" alt="${xml(title)}"/></section>`,
    ),
  );
  files['EPUB/nav.xhtml'] = strToU8(
    xhtml(
      'Contents',
      `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${book.chapters.map((c, i) => `<li><a href="chapter-${i + 1}.xhtml">${xml(c.title || `Chapter ${i + 1}`)}</a></li>`).join('')}</ol></nav>`,
    ),
  );
  book.chapters.forEach((chapter, i) => {
    const name = chapter.title || `Chapter ${i + 1}`;
    files[`EPUB/chapter-${i + 1}.xhtml`] = strToU8(
      xhtml(
        name,
        `<section epub:type="chapter"><h1>${xml(name)}</h1>${paragraphs(chapter.text)
          .map((p) => `<p>${xml(p)}</p>`)
          .join('')}</section>`,
      ),
    );
  });
  files['EPUB/package.opf'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="${lang}"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">urn:uuid:${xml(book.id)}</dc:identifier><dc:title>${xml(title)}</dc:title><dc:creator>${xml(book.author || 'Unknown author')}</dc:creator><dc:language>${lang}</dc:language><dc:description>${xml(book.subtitle)}</dc:description><meta property="dcterms:modified">${new Date(book.updatedAt).toISOString().replace(/\.\d{3}Z$/, 'Z')}</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="style" href="style.css" media-type="text/css"/><item id="cover-image" href="cover.svg" media-type="image/svg+xml" properties="cover-image"/><item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>${book.chapters.map((_, i) => `<item id="c${i + 1}" href="chapter-${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine><itemref idref="cover"/>${book.chapters.map((_, i) => `<itemref idref="c${i + 1}"/>`).join('')}</spine></package>`,
  );
  return zipSync(files, { level: 6 });
}

export function wrapText(
  text: string,
  font: Pick<PDFFont, 'widthOfTextAtSize'>,
  size: number,
  width: number,
): string[] {
  const result: string[] = [];
  for (const raw of text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')) {
    let line = '';
    // Split oversized words too, so a URL or long title cannot leave the page.
    for (const token of raw.split(/(\s+)/)) {
      if (font.widthOfTextAtSize(line + token, size) <= width) {
        line += token;
        continue;
      }
      if (line.trim()) result.push(line.trimEnd());
      line = '';
      for (const char of token.trimStart()) {
        if (font.widthOfTextAtSize(line + char, size) > width && line) {
          result.push(line);
          line = '';
        }
        line += char;
      }
    }
    result.push(line.trimEnd());
  }
  return result;
}
export async function exportPdf(book: Book, fontBytes: Uint8Array): Promise<Uint8Array> {
  validBook(book);
  const [{ PDFDocument, rgb }, { default: fontkit }] = await Promise.all([
    import('pdf-lib'),
    import('@pdf-lib/fontkit'),
  ]);
  const color = (hex: string) =>
    rgb(
      parseInt(hex.slice(1, 3), 16) / 255,
      parseInt(hex.slice(3, 5), 16) / 255,
      parseInt(hex.slice(5, 7), 16) / 255,
    );
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });
  const allText = [
    book.title,
    book.subtitle,
    book.author,
    ...book.chapters.flatMap((c) => [c.title, c.text]),
  ].join('');
  const supported = new Set(font.getCharacterSet());
  const unsupported = [
    ...new Set([...allText].filter((c) => !/\s/u.test(c) && !supported.has(c.codePointAt(0)!))),
  ];
  if (unsupported.length)
    throw new Error(
      `PDF font does not support: ${unsupported.slice(0, 12).join(' ')}. Use EPUB or replace these characters.`,
    );
  // This font/rendering path does not implement complex-script shaping or bidi layout.
  if (/[\u0590-\u0FFF\u1780-\u17FF]/u.test(allText))
    throw new Error(
      'PDF supports Latin, Greek and Cyrillic text in this version. Use EPUB for complex scripts.',
    );
  doc.setTitle(book.title || 'Untitled book');
  doc.setAuthor(book.author);
  doc.setSubject(book.subtitle);
  doc.setLanguage(book.language);
  const W = 419.53,
    H = 595.28,
    margin = 42;
  const theme = themes[book.coverTheme];
  const cover = doc.addPage([W, H]);
  cover.drawRectangle({ x: 0, y: 0, width: W, height: H, color: color(theme.background) });
  cover.drawRectangle({
    x: 22,
    y: 22,
    width: W - 44,
    height: H - 44,
    borderWidth: 0.6,
    borderColor: color(theme.accent),
  });
  cover.drawCircle({
    x: W / 2,
    y: 160,
    size: 80,
    borderWidth: 0.6,
    borderColor: color(theme.accent),
  });
  cover.drawCircle({
    x: W / 2,
    y: 160,
    size: 66,
    borderWidth: 0.6,
    borderColor: color(theme.accent),
  });
  const centered = (text: string, size: number, top: number, leading: number) => {
    const lines = wrapText(text, font, size, W - margin * 2);
    lines.forEach((line, i) =>
      cover.drawText(line, {
        x: (W - font.widthOfTextAtSize(line, size)) / 2,
        y: top - i * leading,
        font,
        size,
        color: color(theme.foreground),
      }),
    );
    return top - lines.length * leading;
  };
  let titleSize = 27;
  while (
    wrapText(book.title || 'Untitled book', font, titleSize, W - margin * 2).length *
      titleSize *
      1.3 >
      210 &&
    titleSize > 13
  )
    titleSize--;
  const titleEnd = centered(book.title || 'Untitled book', titleSize, 470, titleSize * 1.3);
  centered(book.subtitle, 10, titleEnd - 18, 14);
  const authorLines = wrapText(book.author, font, 10, W - margin * 2).length;
  centered(book.author, 10, Math.max(60, 30 + authorLines * 14), 14);
  let page = cover;
  let y = 0;
  let number = 0;
  const addPage = () => {
    page = doc.addPage([W, H]);
    y = H - 55;
    number++;
    page.drawText(String(number), {
      x: W / 2 - 3,
      y: 22,
      size: 9,
      font,
      color: rgb(0.45, 0.45, 0.45),
    });
  };
  const write = (text: string, size: number, leading: number) => {
    for (const line of wrapText(text, font, size, W - margin * 2)) {
      if (y < 50 + leading) addPage();
      page.drawText(line, { x: margin, y, font, size, color: rgb(0.13, 0.16, 0.14) });
      y -= leading;
    }
  };
  for (const [i, chapter] of book.chapters.entries()) {
    addPage();
    write(`${String(i + 1).padStart(2, '0')}`, 10, 25);
    write(chapter.title || `Chapter ${i + 1}`, 22, 29);
    y -= 18;
    for (const paragraph of paragraphs(chapter.text)) {
      write(paragraph, 11, 17);
      y -= 10;
    }
  }
  return doc.save();
}

export function download(data: string | Uint8Array, name: string, type: string): void {
  const blob = new Blob([typeof data === 'string' ? data : new Uint8Array(data)], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
