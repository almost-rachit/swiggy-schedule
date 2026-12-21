import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HTML_PATH = path.resolve(__dirname, 'fft2-slides.html');
const PDF_PATH = path.resolve(__dirname, 'FFT2_Business_Case.pdf');
const PREVIEW_DIR = path.resolve(__dirname, '.preview');

const SLIDE_WIDTH = 1280;
const SLIDE_HEIGHT = 720;

async function exportPdf() {
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });

  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome' });
  } catch {
    browser = await chromium.launch();
  }
  try {
    const context = await browser.newContext({
      viewport: { width: SLIDE_WIDTH, height: SLIDE_HEIGHT },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    await page.goto(pathToFileURL(HTML_PATH).href, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts?.ready);

    // 1. Validate exact 5 slides, zero broken images, zero em-dashes, and zero overflow
    const report = await page.evaluate(
      ({ expectedW, expectedH }) => {
        const slides = Array.from(document.querySelectorAll('.slide'));
        const imgs = Array.from(document.querySelectorAll('img')).map((img) => ({
          src: img.getAttribute('src'),
          complete: img.complete,
          naturalWidth: img.naturalWidth,
        }));
        const overflows = slides.map((el, i) => ({
          slide: i + 1,
          scrollW: el.scrollWidth,
          clientW: el.clientWidth,
          scrollH: el.scrollHeight,
          clientH: el.clientHeight,
          ok:
            el.scrollWidth <= expectedW + 1 &&
            el.scrollHeight <= expectedH + 1,
        }));
        const bodyText = document.body.innerText || '';
        const emDashCount = (bodyText.match(/\u2014/g) || []).length;
        return {
          slideCount: slides.length,
          imgs,
          overflows,
          emDashCount,
        };
      },
      { expectedW: SLIDE_WIDTH, expectedH: SLIDE_HEIGHT }
    );

    if (report.slideCount !== 5) {
      throw new Error(`Expected exactly 5 slides, found ${report.slideCount}`);
    }

    const brokenImgs = report.imgs.filter((i) => !i.complete || i.naturalWidth <= 0);
    if (brokenImgs.length > 0) {
      throw new Error(`Broken images detected: ${JSON.stringify(brokenImgs)}`);
    }

    const badSlides = report.overflows.filter((o) => !o.ok);
    if (badSlides.length > 0) {
      throw new Error(`Slide overflow detected: ${JSON.stringify(badSlides)}`);
    }

    if (report.emDashCount > 0) {
      throw new Error(`Found ${report.emDashCount} forbidden em-dash(es) in slide copy`);
    }

    // 2. Capture preview PNG of each slide for visual inspection
    const slideLocators = page.locator('.slide');
    for (let i = 0; i < report.slideCount; i++) {
      const outPng = path.join(PREVIEW_DIR, `slide-${i + 1}.png`);
      await slideLocators.nth(i).screenshot({ path: outPng });
    }

    // 3. Export print PDF (exact 1280px x 720px per page, printBackground enabled)
    await page.pdf({
      path: PDF_PATH,
      width: `${SLIDE_WIDTH}px`,
      height: `${SLIDE_HEIGHT}px`,
      printBackground: true,
      margin: { top: '0px', right: '0px', bottom: '0px', left: '0px' },
    });

    console.log(`EXPORT_OK: ${PDF_PATH}`);
    console.log(`SLIDES: ${report.slideCount}`);
    console.log(`IMAGES: ${report.imgs.length}/${report.imgs.length} loaded`);
    console.log(`OVERFLOW: none`);
    console.log(`EM_DASHES: ${report.emDashCount}`);
    console.log(`PREVIEWS: ${PREVIEW_DIR}`);
  } finally {
    await browser.close();
  }
}

exportPdf().catch((err) => {
  console.error(`EXPORT_FAILED: ${err.message}`);
  process.exit(1);
});
