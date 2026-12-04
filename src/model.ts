export type CoverTheme = 'forest' | 'terracotta' | 'midnight';
export interface Chapter {
  id: string;
  title: string;
  text: string;
}
export interface Book {
  id: string;
  title: string;
  author: string;
  subtitle: string;
  language: string;
  coverTheme: CoverTheme;
  chapters: Chapter[];
  createdAt: string;
  updatedAt: string;
}
export interface Library {
  version: 1;
  books: Book[];
}
export const STORAGE_KEY = 'book-workspace.v1';
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TEXT = 1_000_000;
const MAX_CHAPTERS = 200;
export const themes = {
  forest: { background: '#314c41', foreground: '#f5edda', accent: '#c7b384' },
  terracotta: { background: '#974e38', foreground: '#fff0db', accent: '#edbd8e' },
  midnight: { background: '#28364e', foreground: '#f1ece4', accent: '#a5b9d4' },
};

export function newChapter(title = 'Untitled chapter'): Chapter {
  return { id: crypto.randomUUID(), title, text: '' };
}
export function newBook(title = 'Untitled book'): Book {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title,
    author: '',
    subtitle: '',
    language: 'en',
    coverTheme: 'forest',
    chapters: [newChapter('Chapter one')],
    createdAt: now,
    updatedAt: now,
  };
}
export function sampleLibrary(): Library {
  const book = newBook('The Art of Noticing');
  book.author = 'Your name';
  book.subtitle = 'Small observations. Extraordinary stories.';
  book.chapters = [
    {
      ...newChapter('An invitation to slow down'),
      text: 'Every story begins with a moment of attention.\n\nA window left open. The sound of rain on a familiar street. A conversation that stays with you long after it ends. The world is full of beginnings, if we give ourselves a little room to notice them.\n\nThis is your room. A quiet place to collect your thoughts, find your voice, and turn an idea into something you can hold.\n\nReplace these words with your own. Start anywhere. Your next chapter is waiting.',
    },
    newChapter('The everyday, seen differently'),
    newChapter('Making room for wonder'),
  ];
  return { version: 1, books: [book] };
}
export function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/u).length : 0;
}
export function bookWords(book: Book): number {
  return book.chapters.reduce((total, chapter) => total + wordCount(chapter.text), 0);
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
function field(x: unknown, max: number, label: string): string {
  if (
    typeof x !== 'string' ||
    x.length > max ||
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/u.test(x) ||
    /[\uD800-\uDFFF]/u.test(x)
  ) {
    throw new Error(`Invalid ${label}.`);
  }
  return x;
}
function date(x: unknown): string {
  if (typeof x !== 'string' || !Number.isFinite(Date.parse(x))) throw new Error('Invalid date.');
  const iso = new Date(x).toISOString();
  if (!/^\d{4}-/.test(iso)) throw new Error('Date is outside the supported range.');
  return iso;
}
function unique(ids: string[]): void {
  if (new Set(ids).size !== ids.length || ids.some((id) => !id.trim()))
    throw new Error('Duplicate or empty identifiers.');
}
export function parseLibrary(raw: string): Library {
  if (new TextEncoder().encode(raw).length > MAX_FILE_BYTES)
    throw new Error('Backup exceeds 10 MB.');
  const data: unknown = JSON.parse(raw);
  if (
    !isRecord(data) ||
    data.version !== 1 ||
    !Array.isArray(data.books) ||
    data.books.length > 100
  )
    throw new Error('Unsupported backup format.');
  const books: Book[] = data.books.map((b: unknown) => {
    if (
      !isRecord(b) ||
      !Array.isArray(b.chapters) ||
      b.chapters.length < 1 ||
      b.chapters.length > MAX_CHAPTERS
    )
      throw new Error('Invalid chapters (1–200 required).');
    if (!['forest', 'terracotta', 'midnight'].includes(String(b.coverTheme)))
      throw new Error('Invalid cover theme.');
    const language = field(b.language, 35, 'language');
    if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(language))
      throw new Error('Invalid language tag.');
    const chapters = b.chapters.map((c: unknown): Chapter => {
      if (!isRecord(c)) throw new Error('Invalid chapter.');
      return {
        id: field(c.id, 100, 'chapter id'),
        title: field(c.title, 200, 'chapter title'),
        text: field(c.text, MAX_TEXT, 'chapter text'),
      };
    });
    unique(chapters.map((c) => c.id));
    return {
      id: field(b.id, 100, 'book id'),
      title: field(b.title, 200, 'title'),
      author: field(b.author, 200, 'author'),
      subtitle: field(b.subtitle, 300, 'subtitle'),
      language,
      coverTheme: b.coverTheme as CoverTheme,
      chapters,
      createdAt: date(b.createdAt),
      updatedAt: date(b.updatedAt),
    };
  });
  unique(books.map((b) => b.id));
  return { version: 1, books };
}
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
export function loadLibrary(storage: StorageLike): { library: Library; error: boolean } {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return { library: raw === null ? sampleLibrary() : parseLibrary(raw), error: false };
  } catch {
    return { library: { version: 1, books: [] }, error: true };
  }
}
export function saveLibrary(storage: StorageLike, library: Library): void {
  // Use the same validation on save and import; never silently truncate a manuscript.
  const serialized = JSON.stringify(library);
  parseLibrary(serialized);
  storage.setItem(STORAGE_KEY, serialized);
}
export function mergeLibraries(current: Library, incoming: Library): Library {
  const copies = incoming.books.map((book) => ({
    ...book,
    id: crypto.randomUUID(),
    chapters: book.chapters.map((c) => ({ ...c, id: crypto.randomUUID() })),
  }));
  const merged: Library = { version: 1, books: [...current.books, ...copies] };
  return parseLibrary(JSON.stringify(merged));
}
export function fileName(title: string): string {
  return (
    title
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
      .replace(/[. ]+$/g, '')
      .slice(0, 100) || 'book'
  );
}
