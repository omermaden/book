import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { PDFDocument } from 'pdf-lib';

async function saved(page: Page) {
  await expect(page.getByText('Saved on this device', { exact: true })).toBeVisible();
}

test('writes, reorders, persists, backs up and restores a manuscript', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New book', exact: true }).click();
  await page.getByLabel('Book title', { exact: true }).fill('İstanbul Defteri');
  await page.getByLabel('Author', { exact: true }).fill('Ömer Maden');
  await page.getByLabel('Book language').selectOption('tr');
  await page.getByLabel('Chapter title').fill('İlk ışık');
  await page.getByLabel('Chapter text').fill('Yağmur dindi.\n\nŞehir uyanıyor.');
  await page.getByRole('button', { name: 'Add chapter', exact: true }).click();
  await page.getByLabel('Chapter title').fill('İkinci gün');
  await page.getByLabel('Chapter text').fill('Yeni bir sayfa.');
  await page.getByRole('button', { name: 'Move chapter up' }).click();
  await expect(page.getByRole('navigation').getByRole('button').first()).toContainText(
    'İkinci gün',
  );
  await saved(page);
  await page.reload();
  await page.getByLabel('Choose a book').selectOption({ label: 'İstanbul Defteri' });
  await expect(page.getByLabel('Chapter text')).toHaveValue('Yeni bir sayfa.');
  await page.getByRole('button', { name: 'Read', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'İkinci gün' })).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up library' }).click();
  const download = await downloadPromise;
  const backupPath = await download.path();
  expect(backupPath).toBeTruthy();
  await page.locator('input[type=file]').setInputFiles(backupPath!);
  await expect(page.getByRole('status')).toContainText('Backup imported as new copies.');
  await expect(page.getByLabel('Choose a book').locator('option')).toHaveCount(4);
});

test('downloads real EPUB, PDF and SVG files', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByLabel('Book title', { exact: true }).fill('Çağrı ve Işık');
  await page.getByLabel('Author', { exact: true }).fill('Ömer Maden');
  await page.getByLabel('Book language').selectOption('tr');
  await page.getByLabel('Chapter text').fill('İstanbul’da güzel bir öğle.\n\nİkinci paragraf.');
  await page.locator('summary').click();
  for (const kind of ['EPUB', 'PDF', 'cover SVG']) {
    const promise = page.waitForEvent('download');
    await page.getByRole('button', { name: `Download ${kind}`, exact: true }).click();
    const download = await promise;
    const bytes = await readFile((await download.path())!);
    if (kind === 'EPUB') {
      expect(download.suggestedFilename()).toMatch(/\.epub$/);
      const files = unzipSync(bytes);
      expect(strFromU8(files['EPUB/chapter-1.xhtml'])).toContain('İstanbul’da güzel bir öğle.');
      await download.saveAs('test-results/sample.epub');
    } else if (kind === 'PDF') {
      const pdf = await PDFDocument.load(bytes);
      expect(pdf.getTitle()).toBe('Çağrı ve Işık');
      expect(pdf.getPageCount()).toBe(4);
      await download.saveAs('test-results/sample.pdf');
    } else expect(bytes.toString()).toContain('<svg');
  }
  expect(errors).toEqual([]);
});

test('keeps corrupt storage intact until explicit reset', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('book-workspace.v1', '{broken'));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Stored data could not be read');
  expect(await page.evaluate(() => localStorage.getItem('book-workspace.v1'))).toBe('{broken');
  await page.getByRole('main').getByRole('button', { name: 'New book' }).click();
  await page.getByLabel('Chapter text').fill('Recoverable writing');
  await expect(page.getByRole('button', { name: 'Local save paused' })).toBeVisible();
  const promise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download original data' }).click();
  expect(await readFile((await (await promise).path())!, 'utf8')).toBe('{broken');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Reset local storage' }).click();
  await saved(page);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('book-workspace.v1')!).books[0].chapters[0].text,
    ),
  ).toBe('Recoverable writing');
});

test('reports a storage failure and still allows a JSON backup', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'book-workspace.v1')
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.goto('/');
  await page.getByLabel('Chapter text').fill('Keep this text');
  await expect(page.getByText('Not saved — download a backup', { exact: true })).toBeVisible();
  const promise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up library' }).click();
  const text = await readFile((await (await promise).path())!, 'utf8');
  expect(JSON.parse(text).books[0].chapters[0].text).toBe('Keep this text');
});

test('prevents another tab from silently overwriting a changed library', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await saved(page);
  const other = await context.newPage();
  await other.goto('/');
  await saved(other);
  await page.getByLabel('Chapter text').fill('Saved in first tab');
  await saved(page);
  await expect(other.getByRole('alert')).toContainText('Another tab changed this library');
  await other.getByLabel('Chapter text').fill('Unsaved in second tab');
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('book-workspace.v1')!).books[0].chapters[0].text,
    ),
  ).toBe('Saved in first tab');
});

test('rejects invalid imports without losing existing work', async ({ page }) => {
  await page.goto('/');
  await saved(page);
  const before = await page.getByLabel('Chapter text').inputValue();
  await page.locator('input[type=file]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":2,"books":[]}'),
  });
  await expect(page.getByRole('status')).toContainText('Import failed');
  await expect(page.getByLabel('Chapter text')).toHaveValue(before);
});

test('supports Turkish UI and mobile layout without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('Interface language').selectOption('tr');
  await expect(page.getByRole('button', { name: 'Kitaplığı yedekle' })).toBeVisible();
  await page.getByLabel('Kitap adı', { exact: true }).fill('Yeni Bir Hikâye');
  await savedTurkish();
  await page.screenshot({ path: 'test-results/mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.reload();
  await expect(page.getByLabel('Arayüz dili')).toHaveValue('tr');
  async function savedTurkish() {
    await expect(page.getByText('Bu cihazda kaydedildi', { exact: true })).toBeVisible();
  }
});

test('describes unfinished features honestly and supports keyboard dialog dismissal', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'About this version' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Not included');
  await expect(dialog).toContainText('AI writing, AI-generated covers');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await saved(page);
  await page.locator('.breadcrumb').click();
  await page.screenshot({ path: 'test-results/desktop.png', fullPage: true });
});

test('confirms deletion and keeps an intentionally empty library after reload', async ({
  page,
}) => {
  await page.goto('/');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Delete book', exact: true }).click();
  await expect(page.getByLabel('Choose a book').locator('option')).toHaveCount(1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete book', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your next story belongs here.' })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('book-workspace.v1') ?? 'null')?.books.length ?? -1,
      ),
    )
    .toBe(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your next story belongs here.' })).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'New book' }).click();
  await expect(page.getByRole('button', { name: 'Delete chapter', exact: true })).toBeDisabled();
});

test('shows literal markup safely and reports unsupported PDF characters', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Chapter text').fill('<script>window.bad = true</script> 🦊');
  await page.getByRole('button', { name: 'Read', exact: true }).click();
  await expect(page.locator('.reading-view p')).toHaveText('<script>window.bad = true</script> 🦊');
  expect(await page.evaluate(() => 'bad' in window)).toBe(false);
  await page.locator('summary').click();
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('PDF font does not support');
  await expect(page.getByRole('button', { name: 'Download PDF', exact: true })).toBeEnabled();
});
