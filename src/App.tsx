import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Download,
  FileText,
  Globe2,
  Info,
  Leaf,
  Library as LibraryIcon,
  LoaderCircle,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  bookWords,
  fileName,
  loadLibrary,
  MAX_FILE_BYTES,
  mergeLibraries,
  newBook,
  newChapter,
  parseLibrary,
  saveLibrary,
  STORAGE_KEY,
  themes,
  wordCount,
  type Book,
  type CoverTheme,
  type Library,
} from './model';
import { coverSvg, download, exportEpub, exportPdf, paragraphs } from './export';
import { en, tr } from './i18n';

function initial() {
  try {
    return loadLibrary(window.localStorage);
  } catch {
    return { library: { version: 1, books: [] } as Library, error: true };
  }
}

export default function App() {
  const [loaded] = useState(initial);
  const [library, setLibrary] = useState(loaded.library);
  const [bookId, setBookId] = useState<string | undefined>(loaded.library.books[0]?.id);
  const [chapterId, setChapterId] = useState<string>();
  const [uiLang, setUiLang] = useState<'en' | 'tr'>(() => {
    try {
      return localStorage.getItem('book-ui-language') === 'tr' ? 'tr' : 'en';
    } catch {
      return 'en';
    }
  });
  const t = uiLang === 'tr' ? tr : en;
  const [mode, setMode] = useState<'write' | 'read'>('write');
  const [saveStatus, setSaveStatus] = useState<'saving' | 'saved' | 'error'>('saving');
  const [block, setBlock] = useState<'corrupt' | 'conflict' | null>(
    loaded.error ? 'corrupt' : null,
  );
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [about, setAbout] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const latest = useRef(library);
  const blocked = useRef(block);
  const lastSaved = useRef<string | null>(null);
  latest.current = library;
  blocked.current = block;
  const book = library.books.find((b) => b.id === bookId) ?? library.books[0];
  const chapter = book?.chapters.find((c) => c.id === chapterId) ?? book?.chapters[0];
  const index = book && chapter ? book.chapters.indexOf(chapter) : 0;
  const words = book ? bookWords(book) : 0;

  const persist = useCallback(() => {
    if (blocked.current) return false;
    try {
      saveLibrary(localStorage, latest.current);
      lastSaved.current = JSON.stringify(latest.current);
      setSaveStatus('saved');
      return true;
    } catch {
      setSaveStatus('error');
      return false;
    }
  }, []);

  useEffect(() => {
    if (block) return;
    setSaveStatus('saving');
    const timer = setTimeout(persist, 350);
    return () => clearTimeout(timer);
  }, [library, block, persist]);

  useEffect(() => {
    document.documentElement.lang = uiLang;
    try {
      localStorage.setItem('book-ui-language', uiLang);
    } catch {
      /* Manuscript save has its own visible status. */
    }
  }, [uiLang]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        persist();
      }
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (lastSaved.current !== JSON.stringify(latest.current) && !persist()) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (
        (event.key === STORAGE_KEY || event.key === null) &&
        event.newValue !== JSON.stringify(latest.current)
      ) {
        blocked.current = 'conflict';
        setBlock('conflict');
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('storage', onStorage);
    };
  }, [persist]);

  useEffect(() => {
    if (about && !dialog.current?.open) dialog.current?.showModal();
    if (!about && dialog.current?.open) dialog.current?.close();
  }, [about]);

  function updateLibrary(next: Library) {
    try {
      const checked = parseLibrary(JSON.stringify(next));
      latest.current = checked;
      setLibrary(checked);
      return true;
    } catch (error) {
      setNotice(t.changeError + message(error));
      return false;
    }
  }
  function editBook(patch: Partial<Book>) {
    if (!book) return;
    updateLibrary({
      ...latest.current,
      books: latest.current.books.map((b) =>
        b.id === book.id ? { ...b, ...patch, updatedAt: new Date().toISOString() } : b,
      ),
    });
  }
  function editChapter(patch: Partial<{ title: string; text: string }>) {
    if (book && chapter)
      editBook({
        chapters: book.chapters.map((c) => (c.id === chapter.id ? { ...c, ...patch } : c)),
      });
  }
  function createBook() {
    if (library.books.length >= 100) return setNotice(t.maxBooks);
    const created = newBook(t.untitled);
    created.language = uiLang;
    created.chapters[0].title = t.firstChapter;
    if (!updateLibrary({ ...latest.current, books: [...latest.current.books, created] })) return;
    setBookId(created.id);
    setChapterId(created.chapters[0].id);
    setMode('write');
  }
  function createChapter() {
    if (!book) return;
    if (book.chapters.length >= 200) return setNotice(t.maxChapters);
    const created = newChapter(`${t.chapter} ${book.chapters.length + 1}`);
    editBook({ chapters: [...book.chapters, created] });
    setChapterId(created.id);
    setMode('write');
  }
  function moveChapter(offset: number) {
    if (!book || index + offset < 0 || index + offset >= book.chapters.length) return;
    const chapters = [...book.chapters];
    [chapters[index], chapters[index + offset]] = [chapters[index + offset], chapters[index]];
    editBook({ chapters });
  }
  function backup() {
    download(JSON.stringify(library, null, 2), 'book-library.json', 'application/json');
    setNotice(t.backupSuccess);
  }
  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error('Maximum file size: 10 MB.');
      const imported = parseLibrary(await file.text());
      const merged = mergeLibraries(latest.current, imported);
      if (!updateLibrary(merged)) return;
      if (imported.books.length) {
        setBookId(merged.books[library.books.length].id);
        setChapterId(undefined);
      }
      setNotice(t.importSuccess);
    } catch (error) {
      setNotice(t.importError + message(error));
    }
  }
  async function exportBook(format: 'pdf' | 'epub' | 'svg') {
    if (!book || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const name = fileName(book.title);
      if (format === 'svg') download(coverSvg(book), `${name}-cover.svg`, 'image/svg+xml');
      else {
        if (format === 'epub') download(exportEpub(book), `${name}.epub`, 'application/epub+zip');
        else {
          const response = await fetch(`${import.meta.env.BASE_URL}fonts/NotoSans-Regular.ttf`);
          if (!response.ok) throw new Error(t.fontError);
          download(
            await exportPdf(book, new Uint8Array(await response.arrayBuffer())),
            `${name}.pdf`,
            'application/pdf',
          );
        }
      }
      setNotice(t.exportSuccess);
    } catch (error) {
      setNotice(t.exportError + message(error));
    } finally {
      setBusy(false);
    }
  }
  function reset() {
    if (window.confirm(t.resetConfirm)) {
      blocked.current = null;
      setBlock(null);
      persist();
    }
  }
  const saveLabel = block
    ? t.blocked
    : saveStatus === 'saved'
      ? t.saved
      : saveStatus === 'saving'
        ? t.saving
        : t.saveError;

  return (
    <div className="app">
      <header className="topbar">
        <a href="#" className="brand" aria-label="Book">
          <span className="brand-icon">
            <BookOpen size={23} />
          </span>
          <span>
            book<span className="brand-dot">.</span>
          </span>
        </a>
        <span className="header-label">{t.room}</span>
        <div className="header-actions">
          <label className="language-picker">
            <Globe2 size={15} />
            <select
              aria-label={t.uiLanguage}
              value={uiLang}
              onChange={(e) => setUiLang(e.target.value as 'en' | 'tr')}
            >
              <option value="en">EN</option>
              <option value="tr">TR</option>
            </select>
          </label>
          <button
            className="icon-button"
            onClick={() => setAbout(true)}
            aria-label={t.capabilities}
          >
            <Info size={19} />
          </button>
          <span className="header-divider" />
          <button className="button ghost" onClick={backup} aria-label={t.backup} title={t.backup}>
            <Download size={16} />
            <span>{t.backup}</span>
          </button>
          {book && (
            <details className="export-menu">
              <summary className={`button primary ${busy ? 'busy' : ''}`} aria-disabled={busy}>
                {busy ? <LoaderCircle className="spin" size={16} /> : <ArrowUpRight size={17} />}
                <span>{t.export}</span>
                <ChevronDown size={14} />
              </summary>
              <div className="dropdown">
                <button disabled={busy} onClick={() => exportBook('pdf')}>
                  <FileText size={16} />
                  {t.pdf}
                </button>
                <button disabled={busy} onClick={() => exportBook('epub')}>
                  <BookOpen size={16} />
                  {t.epub}
                </button>
                <button disabled={busy} onClick={() => exportBook('svg')}>
                  <Leaf size={16} />
                  {t.coverDownload}
                </button>
              </div>
            </details>
          )}
        </div>
      </header>

      {block && (
        <div className="warning" role="alert">
          <p>{t[block]}</p>
          <div>
            <button
              onClick={() => {
                try {
                  download(
                    localStorage.getItem(STORAGE_KEY) ?? '',
                    'book-original.txt',
                    'text/plain',
                  );
                } catch (error) {
                  setNotice(message(error));
                }
              }}
            >
              {t.original}
            </button>
            {block === 'corrupt' ? (
              <button onClick={reset}>{t.reset}</button>
            ) : (
              <button
                onClick={() => {
                  if (window.confirm(t.reloadConfirm)) window.location.reload();
                }}
              >
                {t.reload}
              </button>
            )}
          </div>
        </div>
      )}
      {notice && (
        <div className="notice" role="status">
          <span>{notice}</span>
          <button className="icon-button" onClick={() => setNotice('')} aria-label={t.close}>
            <X size={16} />
          </button>
        </div>
      )}

      <div className="workspace">
        <aside className="sidebar">
          <div className="shelf-heading">
            <LibraryIcon size={16} />
            <span>{t.library}</span>
            <span className="count">{library.books.length}</span>
          </div>
          <select
            className="book-select"
            aria-label={t.librarySelect}
            value={book?.id ?? ''}
            onChange={(e) => {
              setBookId(e.target.value);
              setChapterId(undefined);
            }}
          >
            {!book && <option value="">—</option>}
            {library.books.map((b) => (
              <option value={b.id} key={b.id}>
                {b.title || t.untitled}
              </option>
            ))}
          </select>
          <button className="button new-book" onClick={createBook}>
            <Plus size={16} />
            {t.newBook}
          </button>
          <div className="sidebar-rule" />
          {book && (
            <>
              <div className="outline-heading">
                <span>{t.manuscript}</span>
                <span>{String(book.chapters.length).padStart(2, '0')}</span>
              </div>
              <nav className="chapters" aria-label={t.manuscript}>
                {book.chapters.map((c, i) => (
                  <button
                    key={c.id}
                    className={`chapter-item ${c.id === chapter?.id ? 'active' : ''}`}
                    onClick={() => setChapterId(c.id)}
                    aria-current={c.id === chapter?.id ? 'page' : undefined}
                  >
                    <span className="chapter-number">{String(i + 1).padStart(2, '0')}</span>
                    <span className="chapter-item-content">
                      <span>{c.title || t.untitledChapter}</span>
                      <small>
                        {wordCount(c.text).toLocaleString(uiLang)} {t.words}
                      </small>
                    </span>
                    {c.id === chapter?.id && <span className="active-dot" />}
                  </button>
                ))}
              </nav>
              <button className="add-chapter" onClick={createChapter}>
                <Plus size={15} />
                {t.addChapter}
              </button>
            </>
          )}
          <div className="sidebar-bottom">
            <div className="small-note">
              <ShieldCheck size={18} />
              <span>{t.privacy}</span>
            </div>
            <button className="button import-button" onClick={() => fileInput.current?.click()}>
              <Upload size={15} />
              {t.import}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              aria-label={t.import}
              onChange={importBackup}
            />
            <div className="open-source">
              <span className="online-dot" />
              {t.local}
            </div>
          </div>
        </aside>

        {book && chapter ? (
          <>
            <main className="writing-area">
              <div className="editor-bar">
                <div className="breadcrumb">
                  <BookOpen size={14} />
                  <span>{book.title || t.untitled}</span>
                  <span className="slash">/</span>
                  <span>{String(index + 1).padStart(2, '0')}</span>
                </div>
                <button
                  className={`save-state ${saveStatus === 'error' || block ? 'error' : ''}`}
                  onClick={persist}
                  title={t.save}
                >
                  {saveStatus === 'saved' && !block ? <Check size={14} /> : <Save size={14} />}
                  <span aria-live="polite">{saveLabel}</span>
                </button>
              </div>
              <div className="editor-toolbar">
                <div className="mode-switch">
                  <button
                    className={mode === 'write' ? 'selected' : ''}
                    onClick={() => setMode('write')}
                  >
                    <FileText size={14} />
                    {t.editor}
                  </button>
                  <button
                    className={mode === 'read' ? 'selected' : ''}
                    onClick={() => setMode('read')}
                  >
                    <BookOpen size={14} />
                    {t.preview}
                  </button>
                </div>
                <div className="chapter-controls">
                  <button
                    className="icon-button"
                    disabled={index === 0}
                    aria-label={t.moveUp}
                    onClick={() => moveChapter(-1)}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    className="icon-button"
                    disabled={index === book.chapters.length - 1}
                    aria-label={t.moveDown}
                    onClick={() => moveChapter(1)}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <span className="toolbar-divider" />
                  <button
                    className="icon-button delete"
                    disabled={book.chapters.length === 1}
                    title={book.chapters.length === 1 ? t.lastChapter : t.deleteChapter}
                    aria-label={t.deleteChapter}
                    onClick={() => {
                      if (window.confirm(t.deleteChapterConfirm)) {
                        editBook({ chapters: book.chapters.filter((c) => c.id !== chapter.id) });
                        setChapterId(undefined);
                      }
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <article className="paper">
                <div className="chapter-eyebrow">
                  <span className="eyebrow-line" />
                  {t.section} {String(index + 1).padStart(2, '0')}
                </div>
                {mode === 'write' ? (
                  <>
                    <label className="sr-only" htmlFor="chapter-title">
                      {t.chapterTitle}
                    </label>
                    <input
                      id="chapter-title"
                      className="chapter-title"
                      maxLength={200}
                      value={chapter.title}
                      placeholder={t.untitledChapter}
                      onChange={(e) => editChapter({ title: e.target.value })}
                    />
                    <div className="paper-rule" />
                    <label className="sr-only" htmlFor="chapter-text">
                      {t.text}
                    </label>
                    <textarea
                      id="chapter-text"
                      className="manuscript-input"
                      maxLength={1_000_000}
                      placeholder={t.placeholder}
                      value={chapter.text}
                      onChange={(e) => editChapter({ text: e.target.value })}
                      spellCheck
                      dir="auto"
                    />
                    <span className="editor-help">{t.limits}</span>
                  </>
                ) : (
                  <div className="reading-view" lang={book.language} dir="auto">
                    <h1>{chapter.title || t.untitledChapter}</h1>
                    <div className="paper-rule" />
                    {paragraphs(chapter.text).length ? (
                      paragraphs(chapter.text).map((p, i) => <p key={i}>{p}</p>)
                    ) : (
                      <p className="empty-copy">{t.noText}</p>
                    )}
                  </div>
                )}
              </article>
              <footer className="editor-footer">
                <span>{t.focus}</span>
                <span>
                  {wordCount(chapter.text).toLocaleString(uiLang)} {t.words}
                  <span className="footer-dot">·</span>
                  {Math.ceil(wordCount(chapter.text) / 200)} {t.minutes}
                </span>
              </footer>
            </main>

            <aside className="inspector">
              <div className="inspector-title">
                <span>{t.bookDetails}</span>
                <BookOpen size={16} />
              </div>
              <label className="field-label">
                {t.title}
                <input
                  value={book.title}
                  maxLength={200}
                  onChange={(e) => editBook({ title: e.target.value })}
                  placeholder={t.untitled}
                />
              </label>
              <label className="field-label">
                {t.author}
                <input
                  value={book.author}
                  maxLength={200}
                  onChange={(e) => editBook({ author: e.target.value })}
                  placeholder={t.author}
                />
              </label>
              <label className="field-label">
                {t.subtitle}
                <textarea
                  rows={2}
                  value={book.subtitle}
                  maxLength={300}
                  onChange={(e) => editBook({ subtitle: e.target.value })}
                />
              </label>
              <label className="field-label">
                {t.language}
                <select
                  value={book.language}
                  onChange={(e) => editBook({ language: e.target.value })}
                >
                  {![
                    'en',
                    'tr',
                    'de',
                    'fr',
                    'es',
                    'it',
                    'pt',
                    'el',
                    'ru',
                    'ar',
                    'ja',
                    'zh',
                  ].includes(book.language) && (
                    <option value={book.language}>{book.language}</option>
                  )}
                  <option value="en">English</option>
                  <option value="tr">Türkçe</option>
                  <option value="de">Deutsch</option>
                  <option value="fr">Français</option>
                  <option value="es">Español</option>
                  <option value="it">Italiano</option>
                  <option value="pt">Português</option>
                  <option value="el">Ελληνικά</option>
                  <option value="ru">Русский</option>
                  <option value="ar">العربية (EPUB)</option>
                  <option value="ja">日本語 (EPUB)</option>
                  <option value="zh">中文 (EPUB)</option>
                </select>
              </label>
              <div className="inspector-rule" />
              <div className="cover-heading">
                <span>{t.cover}</span>
                <Leaf size={15} />
              </div>
              <p className="cover-hint">{t.coverHint}</p>
              <div
                className={`cover-preview ${book.coverTheme}`}
                style={{
                  background: themes[book.coverTheme].background,
                  color: themes[book.coverTheme].foreground,
                }}
                data-testid="cover-preview"
              >
                <div className="cover-frame" />
                <div className="cover-type">
                  <span className="cover-title">{book.title || t.untitled}</span>
                  <span className="cover-subtitle">{book.subtitle}</span>
                </div>
                <div className="cover-art">
                  <i />
                  <i />
                  <i />
                </div>
                <div className="cover-author">{book.author}</div>
              </div>
              <div className="theme-options" role="group" aria-label={t.cover}>
                {(Object.keys(themes) as CoverTheme[]).map((theme) => (
                  <button
                    key={theme}
                    className={`theme-dot ${book.coverTheme === theme ? 'chosen' : ''}`}
                    style={{ background: themes[theme].background }}
                    aria-label={t[theme]}
                    aria-pressed={book.coverTheme === theme}
                    onClick={() => editBook({ coverTheme: theme })}
                  >
                    {book.coverTheme === theme && <Check size={13} />}
                  </button>
                ))}
              </div>
              <p className="cover-note">{t.coverNote}</p>
              <div className="book-stats">
                <div>
                  <strong>{words.toLocaleString(uiLang)}</strong>
                  <span>{t.words}</span>
                </div>
                <div>
                  <strong>{book.chapters.length}</strong>
                  <span>{t.chapters}</span>
                </div>
                <div>
                  <strong>{Math.ceil(words / 200)}</strong>
                  <span>{t.minutes}</span>
                </div>
              </div>
              <button
                className="delete-book"
                onClick={() => {
                  if (window.confirm(t.deleteBookConfirm)) {
                    updateLibrary({
                      ...latest.current,
                      books: latest.current.books.filter((b) => b.id !== book.id),
                    });
                    setBookId(undefined);
                    setChapterId(undefined);
                  }
                }}
              >
                <Trash2 size={13} />
                {t.deleteBook}
              </button>
            </aside>
          </>
        ) : (
          <main className="empty-state">
            <BookOpen size={48} strokeWidth={1} />
            <h1>{t.empty}</h1>
            <p>{t.emptyHint}</p>
            <button className="button primary" onClick={createBook}>
              <Plus size={17} />
              {t.newBook}
            </button>
          </main>
        )}
      </div>
      <dialog
        ref={dialog}
        className="about-dialog"
        onCancel={() => setAbout(false)}
        onClose={() => setAbout(false)}
      >
        <button
          className="icon-button dialog-close"
          aria-label={t.close}
          onClick={() => setAbout(false)}
        >
          <X size={20} />
        </button>
        <span className="about-icon">
          <BookOpen size={30} />
        </span>
        <h2>{t.aboutTitle}</h2>
        <p>{t.aboutText}</p>
        <h3>{t.implemented}</h3>
        <p>{t.availableText}</p>
        <h3>{t.future}</h3>
        <p>{t.futureText}</p>
        <div className="pdf-note">{t.pdfNote}</div>
        <a href="https://github.com/omermaden/book" target="_blank" rel="noreferrer">
          GitHub <ArrowUpRight size={14} />
        </a>
      </dialog>
    </div>
  );
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
