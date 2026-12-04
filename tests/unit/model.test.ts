import { describe, expect, it } from 'vitest';
import {
  fileName,
  loadLibrary,
  mergeLibraries,
  newBook,
  parseLibrary,
  sampleLibrary,
  saveLibrary,
  STORAGE_KEY,
  wordCount,
} from '../../src/model';

describe('manuscript data and local persistence', () => {
  it('round-trips Unicode text and preserves chapter order', () => {
    const library = sampleLibrary();
    library.books[0].title = 'İstanbul’da Bir Gün — Ω Ж';
    library.books[0].chapters[0].text = 'Işık, yağmur, çığ.\n\nİkinci paragraf. 🌿';
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
    };
    saveLibrary(storage, library);
    expect(loadLibrary(storage)).toEqual({ library, error: false });
    expect(parseLibrary(JSON.stringify(library))).toEqual(library);
  });
  it('distinguishes an intentionally empty library from a new installation', () => {
    expect(
      loadLibrary({ getItem: () => '{"version":1,"books":[]}', setItem() {} }).library.books,
    ).toEqual([]);
    expect(loadLibrary({ getItem: () => null, setItem() {} }).library.books).toHaveLength(1);
  });
  it('never overwrites corrupted data or reports a failed save as successful', () => {
    let writes = 0;
    const storage = {
      getItem: () => '{broken',
      setItem() {
        writes++;
        throw new Error('quota');
      },
    };
    expect(loadLibrary(storage).error).toBe(true);
    expect(writes).toBe(0);
    expect(() => saveLibrary(storage, sampleLibrary())).toThrow('quota');
    expect(writes).toBe(1);
  });
  it('handles inaccessible storage', () => {
    expect(
      loadLibrary({
        getItem() {
          throw new Error('blocked');
        },
        setItem() {},
      }).error,
    ).toBe(true);
  });
  it.each([
    { version: 2, books: [] },
    { version: 1, books: [null] },
    { version: 1, books: [{ ...newBook(), chapters: [] }] },
    { version: 1, books: [{ ...newBook(), language: 'en" onload="bad' }] },
    { version: 1, books: [{ ...newBook(), title: '\u0000' }] },
    { version: 1, books: [{ ...newBook(), title: '\uD800' }] },
    { version: 1, books: [{ ...newBook(), updatedAt: 'yesterday' }] },
    { version: 1, books: [{ ...newBook(), coverTheme: '__proto__' }] },
  ])('rejects invalid backup %#', (invalid) => {
    expect(() => parseLibrary(JSON.stringify(invalid))).toThrow();
  });
  it('rejects duplicate identities and oversized imports', () => {
    const b = newBook();
    expect(() => parseLibrary(JSON.stringify({ version: 1, books: [b, b] }))).toThrow('Duplicate');
    b.chapters = [b.chapters[0], b.chapters[0]];
    expect(() => parseLibrary(JSON.stringify({ version: 1, books: [b] }))).toThrow('Duplicate');
    expect(() => parseLibrary(' '.repeat(10 * 1024 * 1024 + 1))).toThrow('10 MB');
  });
  it('imports copies without replacing books with matching IDs', () => {
    const current = sampleLibrary();
    const merged = mergeLibraries(current, current);
    expect(merged.books).toHaveLength(2);
    expect(merged.books[0]).toEqual(current.books[0]);
    expect(merged.books[1].id).not.toBe(current.books[0].id);
    expect(merged.books[1].chapters[0].id).not.toBe(current.books[0].chapters[0].id);
    expect(merged.books[1].chapters[0].text).toBe(current.books[0].chapters[0].text);
  });
  it('counts whitespace-separated words and makes safe download names', () => {
    expect(wordCount('  Merhaba\n dünya\t again  ')).toBe(3);
    expect(wordCount(' \n ')).toBe(0);
    expect(fileName('a/b:c*? <>')).toBe('abc');
    expect(fileName('...')).toBe('book');
    expect(STORAGE_KEY).toBe('book-workspace.v1');
  });
});
