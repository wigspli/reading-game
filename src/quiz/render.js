// Turns the study card and answer key pages into PNG and PDF files,
// using a hidden copy of Chrome (Playwright).

import { createRequire } from 'node:module';

export function loadChromium() {
  try {
    const require = createRequire(import.meta.url);
    return require('playwright').chromium;
  } catch {
    return null;
  }
}

export async function renderAll({ cardsPage, answerKeyPage, cardCount, out }) {
  const chromium = loadChromium();
  if (!chromium) return { ok: false, reason: 'no-chrome' };

  const browser = await chromium.launch();
  try {
    // Study cards: PNGs at 1920 x 1080 for your slide deck.
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
    const page = await context.newPage();
    await page.setContent(cardsPage, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => window.fitCards());
    const cards = await page.$$('.card');
    const pngs = [];
    for (let i = 0; i < cards.length; i++) {
      const file = out.cardPng(i + 1);
      await cards[i].screenshot({ path: file });
      pngs.push(file);
    }
    // Study cards: one PDF for Google Classroom.
    await page.emulateMedia({ media: 'print' });
    await page.pdf({ path: out.cardsPdf, width: '1280px', height: '720px', printBackground: true, preferCSSPageSize: true });
    await context.close();

    // Answer key PDF.
    const keyPage = await browser.newPage();
    await keyPage.setContent(answerKeyPage, { waitUntil: 'load' });
    await keyPage.evaluate(() => document.fonts.ready);
    await keyPage.pdf({ path: out.answerKeyPdf, format: 'Letter', printBackground: true, preferCSSPageSize: true });
    const keyPages = await keyPage.evaluate(() => document.querySelectorAll('.page').length);
    await keyPage.close();

    return { ok: true, pngs, overflow, cardCount, keyPages };
  } finally {
    await browser.close();
  }
}
