import { expect, type Page } from '@playwright/test';

/** The expected reader is determined independently of the rendered markup. */
export async function expectsNativePdf(page: Page) {
  const engine = page.context().browser()?.browserType().name();
  return engine !== 'webkit' && await page.evaluate(() => navigator.pdfViewerEnabled === true);
}

export async function expectCompatiblePage(page: Page, number: number, text: string | null) {
  await expect(page.locator('iframe[title]')).toHaveCount(0);
  const viewer = page.getByRole('region', { name: /^Visor compatible:/u });
  await expect(viewer).toBeVisible();
  await expect(viewer).toHaveAttribute('tabindex', '0');
  await expect(viewer.getByRole('status', {
    name: `Documento PDF cargado, página ${number}`, exact: true,
  })).toBeVisible();
  const sheet = viewer.locator(`.react-pdf__Page[data-page-number="${number}"]`);
  const layer = sheet.locator('.react-pdf__Page__textContent');
  if (text === null) await expect(layer).toHaveText(''); // Image-only scan
  else await expect(layer).toContainText(text);
  const canvas = sheet.locator('canvas.react-pdf__Page__canvas');
  await expect(canvas).toBeVisible();
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => {
    const { width, height } = element;
    const context = element.getContext('2d');
    if (!context || !width || !height) return false;
    const { data } = context.getImageData(0, 0, width, height);
    let ink = 0;
    let paper = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 220) continue;
      if (Math.max(data[i], data[i + 1], data[i + 2]) < 160) ink++;
      if (Math.min(data[i], data[i + 1], data[i + 2]) > 240) paper++;
      if (ink > 40 && paper > 2000) return true;
    }
    return false;
  }), { message: 'PDF.js must paint visible content on the sheet' }).toBe(true);
  return { viewer, canvas };
}

export async function expectPdfViewer(page: Page, number: number, text: string) {
  if (await expectsNativePdf(page)) {
    const viewer = page.locator('iframe[title]');
    await expect(viewer).toBeVisible();
    await expect(viewer).toHaveAttribute('src', /^blob:/u);
    return { native: true as const, viewer };
  }
  return { native: false as const, ...await expectCompatiblePage(page, number, text) };
}
