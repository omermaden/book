import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { coverSvg, escapeXml, exportEpub, exportPdf, wrapText } from '../../src/export';
import { newBook, newChapter } from '../../src/model';

const font = () => readFile(new URL('../../public/fonts/NotoSans-Regular.ttf', import.meta.url));
const book = () => {
  const b = newBook('İstanbul & <Stories>');
  b.author = 'Ömer Maden';
  b.language = 'tr';
  b.subtitle = 'Bir günün hikâyesi';
  b.chapters[0].title = 'Işık ve yağmur';
  b.chapters[0].text = 'Çağrı, öğle, ışık.\n\n<script>alert("x")</script> & güzel günler.';
  b.chapters.push({ ...newChapter('İkinci bölüm'), text: 'Son.' });
  return b;
};

describe('publishing files', () => {
  it('builds an EPUB with first, uncompressed mimetype and a complete ordered spine', () => {
    const b = book();
    const bytes = exportEpub(b);
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint16(8, true)).toBe(0);
    expect(strFromU8(bytes.slice(30, 38))).toBe('mimetype');
    const files = unzipSync(bytes);
    expect(strFromU8(files.mimetype)).toBe('application/epub+zip');
    expect(strFromU8(files['META-INF/container.xml'])).toContain('EPUB/package.opf');
    const opf = strFromU8(files['EPUB/package.opf']);
    expect(opf).toContain('<dc:language>tr</dc:language>');
    expect(opf).toContain('<itemref idref="cover"/><itemref idref="c1"/><itemref idref="c2"/>');
    expect(opf).toContain('properties="nav"');
    expect(opf).toContain('properties="cover-image"');
    const chapter = strFromU8(files['EPUB/chapter-1.xhtml']);
    expect(chapter).toContain('Çağrı, öğle, ışık.');
    expect(chapter).not.toContain('<script>');
    expect(chapter).toContain('&lt;script&gt;');
    expect(strFromU8(files['EPUB/nav.xhtml'])).toContain('chapter-2.xhtml');
  });
  it('escapes all user text in cover and package XML', () => {
    const svg = coverSvg(book());
    expect(svg).toContain('&amp;');
    expect(svg).toContain('&lt;Stories&gt;');
    expect(escapeXml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&apos;');
  });
  it('wraps long words as well as newlines within the available width', () => {
    const mockFont = { widthOfTextAtSize: (text: string, size: number) => [...text].length * size };
    expect(wrapText('hello world\nABCDEFGHIJKLM', mockFont, 1, 6)).toEqual([
      'hello',
      'world',
      'ABCDEF',
      'GHIJKL',
      'M',
    ]);
    expect(wrapText('a\n\nb', mockFont, 1, 6)).toEqual(['a', '', 'b']);
  });
  it('exports a paginated PDF with embedded Turkish characters and metadata', async () => {
    const b = book();
    b.chapters[0].text = 'Çığ, ıhlamur, öğle, Şişli. '.repeat(600);
    const bytes = await exportPdf(b, await font());
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getTitle()).toBe(b.title);
    expect(pdf.getAuthor()).toBe(b.author);
    expect(pdf.getPageCount()).toBeGreaterThan(4);
    expect(pdf.getPages().every((p) => p.getWidth() === 419.53)).toBe(true);
  });
  it('rejects unsupported characters rather than exporting missing glyphs', async () => {
    const b = book();
    b.chapters[0].text = 'An emoji: 🦊';
    await expect(exportPdf(b, await font())).rejects.toThrow('does not support');
    b.chapters[0].text = 'مرحبا';
    await expect(exportPdf(b, await font())).rejects.toThrow();
  });
});
