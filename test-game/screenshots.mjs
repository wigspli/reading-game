// npm run shots
// Builds the game, then takes screenshots of board mode (1920x1080) and
// device mode (1366x768). Saved in output/screenshots/.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serveDist } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = 'output/screenshots';
mkdirSync(OUT, { recursive: true });

// Same "random" order every time, so screenshots are repeatable.
const seeded = () => {
  let a = 12345;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const tap = (page, selector) => page.locator(selector).first().click();
const shot = async (page, name) => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`  ${OUT}/${name}.png`);
};

async function setup(page, { course, packId, mode, readAloud = false, timer = 0, round = 'evidence' }) {
  await tap(page, `[data-action="course"][data-value="${course}"]`);
  await tap(page, `[data-action="pack"][data-value="${packId}"]`);
  await tap(page, `[data-action="mode"][data-value="${mode}"]`);
  await tap(page, `[data-action="round"][data-value="${round}"]`);
  if (readAloud || timer) {
    await tap(page, '.teacher-settings summary');
    if (readAloud) await tap(page, '[data-action="readAloud"][data-value="on"]');
    if (timer) await tap(page, `[data-action="timer"][data-value="${timer}"]`);
  }
}

const server = await serveDist();
const browser = await chromium.launch();
try {
  // Board mode
  const board = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await board.addInitScript(seeded);
  await board.goto(server.url);
  await shot(board, 'board-1-home');
  await setup(board, { course: 'SS6', packId: 'ss6-qin-han', mode: 'board', readAloud: true, timer: 60 });
  await shot(board, 'board-2-options');
  await tap(board, '[data-action="start"]');
  await shot(board, 'board-3-question');
  // Tap a wrong sentence on purpose to show the "every miss teaches" view.
  const right = await board.evaluate(() => document.querySelector('.claim-text').textContent);
  console.log(`  (claim: ${right})`);
  await tap(board, '.sentence:not(.proof) >> nth=0');
  await shot(board, 'board-4-after-answer');
  await tap(board, '.rail [data-action="next"]');
  await shot(board, 'board-5-scores');
  await tap(board, '.rail [data-action="end"]');
  await tap(board, '.rail [data-action="end"]');
  await shot(board, 'board-6-end');

  // Device mode
  const device = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  await device.addInitScript(seeded);
  await device.goto(server.url);
  await setup(device, { course: 'SS7', packId: 'ss7-constitution-preamble', mode: 'device' });
  await tap(device, '[data-action="count"][data-value="5"]');
  await shot(device, 'device-1-options');
  await tap(device, '[data-action="start"]');
  await shot(device, 'device-2-question');
  // Play all 5: tap sentence 1 each time (some right, some wrong).
  for (let i = 0; i < 5; i++) {
    await tap(device, '.sentence >> nth=0');
    if (i === 0) await shot(device, 'device-3-after-answer');
    await tap(device, '[data-action="next"]');
  }
  await shot(device, 'device-4-end');
  await tap(device, '[data-action="retry"]');
  await shot(device, 'device-5-retry');

  // Board mode with the longest passage in the samples (SS7, passage p1).
  const long = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await long.addInitScript(seeded);
  await long.goto(server.url);
  await setup(long, { course: 'SS7', packId: 'ss7-constitution-preamble', mode: 'board' });
  await tap(long, '[data-action="start"]');
  for (let i = 0; i < 8; i++) {
    const first = await long.locator('.sentence').first().textContent();
    if (first.includes('American Revolution')) break;
    await tap(long, '.rail [data-action="skip"]');
  }
  await shot(long, 'board-7-long-passage');

  // Headline Desk with its bonus word (board)
  const hd = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await hd.addInitScript(seeded);
  await hd.goto(server.url);
  await setup(hd, { course: 'SS6', packId: 'ss6-qin-han', mode: 'board', round: 'headline' });
  await tap(hd, '[data-action="start"]');
  await shot(hd, 'board-8-headline');
  await tap(hd, '.choice-card >> nth=1');
  await shot(hd, 'board-9-headline-answered');
  await tap(hd, '.rail [data-action="next"]');
  if (await hd.locator('.vocab-sentence').count()) {
    await shot(hd, 'board-10-bonus-word');
    await tap(hd, '.choice-card >> nth=0');
    await shot(hd, 'board-11-bonus-answered');
  }

  // Sort It (board): a columns sort and an order sort
  const st = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await st.addInitScript(seeded);
  await st.goto(server.url);
  await setup(st, { course: 'SS6', packId: 'ss6-qin-han', mode: 'board', round: 'sort' });
  await tap(st, '[data-action="start"]');
  for (let k = 0; k < 2; k++) {
    const kind = (await st.locator('.slots').count()) ? 'order' : 'groups';
    await shot(st, `board-12-sort-${kind}-start`);
    await tap(st, '.tray .sort-card >> nth=0');
    await shot(st, `board-13-sort-${kind}-picked`);
    // Place every card: groups alternate, order goes in tray order.
    let n = 0;
    while (await st.locator('.tray .sort-card').count()) {
      if (!(await st.locator('.sort-card.selected').count())) await tap(st, '.tray .sort-card >> nth=0');
      const target = kind === 'order' ? `.slot.empty >> nth=0` : `.group >> nth=${n % 2}`;
      await tap(st, target);
      n++;
    }
    await shot(st, `board-14-sort-${kind}-placed`);
    await tap(st, '[data-action="check-sort"]');
    await shot(st, `board-15-sort-${kind}-checked`);
    await tap(st, '.rail [data-action="next"]');
    if (await st.locator('[data-action="start-turn"]').count()) await tap(st, '[data-action="start-turn"]');
    else break;
  }

  // Device: headline and sort
  const dh = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  await dh.addInitScript(seeded);
  await dh.goto(server.url);
  await setup(dh, { course: 'SS7', packId: 'ss7-constitution-preamble', mode: 'device', round: 'headline' });
  await tap(dh, '[data-action="start"]');
  await shot(dh, 'device-6-headline');
  await tap(dh, '.choice-card >> nth=0');
  await shot(dh, 'device-7-headline-answered');
  const ds = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  await ds.addInitScript(seeded);
  await ds.goto(server.url);
  await setup(ds, { course: 'SS7', packId: 'ss7-constitution-preamble', mode: 'device', round: 'sort' });
  await tap(ds, '[data-action="start"]');
  await shot(ds, 'device-8-sort');
} finally {
  await browser.close();
  server.close();
}
