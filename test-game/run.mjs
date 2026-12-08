// npm run test:game
// Builds the game, opens it in a hidden Chrome, and checks the classroom rules:
//   - board mode tap targets are at least 64px
//   - board mode passage text is at least 40px, on every Evidence Hunt item
//   - nothing depends on hover, right-click, double-click, or the keyboard
//   - no calls to the internet, and nothing saved on the device
//   - right and wrong are shown with icons and words, not color alone
//   - full play-throughs of board mode and device mode
//   - no em dashes on any screen

import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serveDist } from './serve.mjs';
import { checkPack } from '../src/pack/index.js';

const { chromium } = createRequire(import.meta.url)('playwright');

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`ok      ${name}`);
  } else {
    failed += 1;
    console.log(`FAILED  ${name}${detail ? `\n        ${detail}` : ''}`);
  }
}

// Answers, looked up by claim text, straight from the packs.
const answers = new Map();
for (const f of readdirSync('packs').filter(f => f.endsWith('.md') && !f.startsWith('_'))) {
  const { pack } = checkPack(readFileSync(`packs/${f}`, 'utf8'));
  for (const item of pack.items.filter(i => i.type === 'evidence')) {
    answers.set(item.claim.text, item.answer.none ? 'none' : String(item.answer.n));
  }
}

// ---------------------------------------------------------------------------
// Static checks on the built files

const assets = readdirSync('dist/assets');
const css = assets.filter(f => f.endsWith('.css')).map(f => readFileSync(`dist/assets/${f}`, 'utf8')).join('\n');
const js = assets.filter(f => f.endsWith('.js')).map(f => readFileSync(`dist/assets/${f}`, 'utf8')).join('\n');
const html = readFileSync('dist/index.html', 'utf8');

check('no :hover styles anywhere', !/:hover/.test(css));
check('no hover, right-click, double-click, or keyboard handlers', !/(mouseover|mouseenter|contextmenu|dblclick|keydown|keyup|keypress)/.test(js));
check('no links to outside websites in the built files', !/https?:\/\/(?!www\.w3\.org)/.test(css + html + js.replace(/https?:\/\/(github\.com|vite\.dev|vitejs\.dev)[^\s"'`]*/g, '')));
check('fonts are bundled with the game', assets.some(f => f.endsWith('.woff2')));
check('no saving to the device in the code', !/(localStorage|sessionStorage|indexedDB|document\.cookie)/.test(js));

// ---------------------------------------------------------------------------

const server = await serveDist();
const browser = await chromium.launch();
const outside = [];

async function open(viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('request', req => {
    if (!req.url().startsWith(server.url) && !req.url().startsWith('data:')) outside.push(req.url());
  });
  page.on('pageerror', err => check('no page errors', false, err.message));
  await page.goto(server.url);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

const tap = (page, selector) => page.locator(selector).first().click();

async function setup(page, course, packId, mode, count = 'all') {
  await tap(page, `[data-action="course"][data-value="${course}"]`);
  await tap(page, `[data-action="pack"][data-value="${packId}"]`);
  await tap(page, `[data-action="mode"][data-value="${mode}"]`);
  await tap(page, `[data-action="count"][data-value="${count}"]`);
  await tap(page, '[data-action="start"]');
}

async function rightAnswer(page) {
  const claim = (await page.locator('.claim-text').textContent()).trim();
  return answers.get(claim);
}

async function smallTargets(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter(b => b.offsetParent !== null)
      .map(b => {
        const r = b.getBoundingClientRect();
        const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--scale')) || 1;
        // Measure in board pixels (the board is scaled to fit the screen).
        return { text: b.innerText.trim().replace(/\s+/g, ' '), w: r.width / scale, h: r.height / scale };
      })
      .filter(b => b.w < 64 || b.h < 64)
  );
}

async function noLongDashes(page, where) {
  const text = await page.evaluate(() => document.body.innerText);
  check(`no em dashes on the ${where} screen`, !/—|–|--/.test(text));
}

try {
  // -------------------------------------------------------------------------
  // Board mode at 1920 x 1080
  for (const [course, packId] of [['SS6', 'ss6-qin-han'], ['SS7', 'ss7-constitution-preamble']]) {
    const page = await open({ width: 1920, height: 1080 });
    await setup(page, course, packId, 'board');
    const total = Number((await page.locator('.progress').textContent()).match(/of (\d+)/)[1]);
    let minFont = Infinity;
    const overflowing = [];
    let smallest = [];
    let expectSun = 0;
    let expectMoon = 0;
    for (let i = 0; i < total; i++) {
      const info = await page.evaluate(() => {
        const passage = document.querySelector('.board .passage');
        const font = Math.min(...[...passage.querySelectorAll('.sentence .text')].map(t => parseFloat(getComputedStyle(t).fontSize)));
        const spill = [...passage.querySelectorAll('.sentence')].some(s => s.scrollHeight > s.clientHeight + 1) || passage.scrollHeight > passage.clientHeight + 1;
        return { font, spill };
      });
      minFont = Math.min(minFont, info.font);
      if (info.spill) overflowing.push((await page.locator('.claim-text').textContent()).trim());
      const small = await smallTargets(page);
      if (small.length) smallest = small;
      if (i === 0) await noLongDashes(page, `board question (${packId})`);

      // Team Sun answers right, Team Moon answers wrong.
      const right = await rightAnswer(page);
      const sunTurn = (await page.locator('.turn-banner').textContent()).includes('Sun');
      const pick = sunTurn ? right : right === 'none' ? '1' : 'none';
      await tap(page, `[data-action="pick"][data-choice="${pick}"]`);
      if (sunTurn) expectSun += 1;

      if (i === 0) {
        const proofText = await page.locator('.proof').first().innerText();
        check('board: the correct answer is marked with words, not just color', /(Proof|You found it)/.test(proofText));
        const points = await page.locator('.points').count();
        check('board: a right answer shows "+1 point"', points === 1);
        await noLongDashes(page, `board feedback (${packId})`);
      }
      if (i === 1) {
        const wrongText = await page.locator('.wrong-pick').first().innerText();
        check('board: a wrong pick is marked "Your pick" with an X, and the proof is shown', /Your pick/.test(wrongText) && (await page.locator('.proof').count()) === 1);
        const why = await page.locator('.feedback-why').count();
        check('board: every miss shows the "why" line', why === 1);
      }
      const small2 = await smallTargets(page);
      if (small2.length) smallest = small2;

      await tap(page, '.rail [data-action="next"]');
      if (i < total - 1) {
        const scoresSmall = await smallTargets(page);
        if (scoresSmall.length) smallest = scoresSmall;
        await tap(page, '[data-action="start-turn"]');
      }
    }
    check(`board (${packId}): passage text is at least 40px on every item (smallest: ${minFont}px)`, minFont >= 40);
    check(`board (${packId}): no passage text spills out of its box`, overflowing.length === 0, `spills on: ${overflowing.join(' | ')}`);
    check(`board (${packId}): every tap target is at least 64px`, smallest.length === 0, JSON.stringify(smallest));
    const endTitle = await page.locator('.end-title').textContent();
    const scores = await page.locator('.panel-score').allTextContents();
    check(`board (${packId}): end screen announces the winner`, endTitle.includes('Team Sun wins!') && scores[0] === String(expectSun) && scores[1] === String(expectMoon), `${endTitle} ${scores}`);
    await noLongDashes(page, `board end (${packId})`);
    const storage = await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length);
    check(`board (${packId}): nothing saved on the device`, storage === 0);
    await page.close();
  }

  // Teacher controls: undo, reveal, skip, end
  {
    const page = await open({ width: 1920, height: 1080 });
    await setup(page, 'SS6', 'ss6-qin-han', 'board');
    const right = await rightAnswer(page);
    await tap(page, `[data-action="pick"][data-choice="${right}"]`);
    await tap(page, '.rail [data-action="undo"]');
    const sun = await page.locator('.team-chip').first().locator('.team-score').textContent();
    check('teacher: Undo point takes the point back', sun === '0');
    await tap(page, '.rail [data-action="next"]');
    await tap(page, '[data-action="start-turn"]');
    await tap(page, '.rail [data-action="reveal"]');
    check('teacher: Reveal shows the proof without giving a point', (await page.locator('.proof').count()) === 1 && (await page.locator('.points').count()) === 0);
    await tap(page, '.rail [data-action="next"]');
    await tap(page, '[data-action="start-turn"]');
    const before = await page.locator('.progress').textContent();
    await tap(page, '.rail [data-action="skip"]');
    const after = await page.locator('.progress').textContent();
    check('teacher: Skip moves to the next item', before !== after);
    await tap(page, '.rail [data-action="end"]');
    check('teacher: End game needs a second tap', (await page.locator('[data-screen="play"]').count()) === 1);
    await tap(page, '.rail [data-action="end"]');
    check('teacher: End game shows the end screen', (await page.locator('[data-screen="end"]').count()) === 1);
    await page.close();
  }

  // Timer runs out
  {
    const page = await open({ width: 1920, height: 1080 });
    await page.clock.install();
    await tap(page, '[data-action="course"][data-value="SS6"]');
    await tap(page, '[data-action="pack"]');
    await tap(page, '[data-action="mode"][data-value="board"]');
    await tap(page, '.teacher-settings summary');
    await tap(page, '[data-action="timer"][data-value="30"]');
    await tap(page, '[data-action="start"]');
    check('timer: starts at 0:30', (await page.locator('.timer-text').textContent()) === '0:30');
    await page.clock.runFor(31000);
    const head = await page.locator('.feedback-head').textContent();
    check('timer: when time is up, the answer shows with no point', head.includes("Time's up") && (await page.locator('.points').count()) === 0);
    await page.close();
  }

  // -------------------------------------------------------------------------
  // Device mode at 1366 x 768
  {
    const page = await open({ width: 1366, height: 768 });
    await setup(page, 'SS7', 'ss7-constitution-preamble', 'device', 5);
    await noLongDashes(page, 'device question');
    let fitsOnScreen = true;
    let rightCount = 0;
    for (let i = 0; i < 5; i++) {
      const fits = await page.evaluate(() => {
        const last = document.querySelector('.no-evidence').getBoundingClientRect();
        return last.bottom <= window.innerHeight;
      });
      if (!fits) fitsOnScreen = false;
      const right = await rightAnswer(page);
      // Get the first two right, miss the rest.
      const pick = i < 2 ? right : right === 'none' ? '1' : 'none';
      if (i < 2) rightCount += 1;
      await tap(page, `[data-action="pick"][data-choice="${pick}"]`);
      const nextVisible = await page.locator('[data-action="next"]').isVisible();
      const nextOnScreen = await page.evaluate(() => document.querySelector('[data-action="next"]').getBoundingClientRect().bottom <= window.innerHeight);
      if (!nextVisible || !nextOnScreen) check('device: Next button is on screen after answering', false);
      await tap(page, '[data-action="next"]');
    }
    check('device: the passage and "No evidence" fit on a 1366x768 screen', fitsOnScreen);
    const card = await page.locator('.teacher-card').innerText();
    check('device: end screen shows a "Show your teacher" card with lesson, score, and date', card.includes('Show your teacher') && card.includes('The Preamble') && card.includes(`${rightCount} of 5`) && /\d{4}/.test(card), card);
    check('device: no name is asked for anywhere', (await page.locator('input').count()) === 0);
    await noLongDashes(page, 'device end');
    await tap(page, '[data-action="retry"]');
    const progress = await page.locator('.progress').textContent();
    check('device: "Try the ones I missed" replays only the missed items', progress.includes('of 3'), progress);
    for (let i = 0; i < 3; i++) {
      const right = await rightAnswer(page);
      await tap(page, `[data-action="pick"][data-choice="${right}"]`);
      await tap(page, '[data-action="next"]');
    }
    const card2 = await page.locator('.teacher-card').innerText();
    check('device: after a retry, the card shows the first try and the retry', card2.includes(`First try\n${rightCount} of 5`) || (card2.includes(`${rightCount} of 5`) && card2.includes('3 of 3')), card2);
    const storage = await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length);
    check('device: nothing saved on the device', storage === 0);
    await page.close();
  }

  // Larger text and read-aloud settings
  {
    const page = await open({ width: 1920, height: 1080 });
    await tap(page, '[data-action="course"][data-value="SS6"]');
    await tap(page, '[data-action="pack"]');
    await tap(page, '[data-action="mode"][data-value="board"]');
    await tap(page, '.teacher-settings summary');
    await tap(page, '[data-action="readAloud"][data-value="on"]');
    await tap(page, '[data-action="bigText"][data-value="on"]');
    await tap(page, '[data-action="start"]');
    check('settings: read-aloud button appears when turned on', (await page.locator('.read-aloud').count()) === 1);
    const font = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.sentence .text')).fontSize));
    check(`settings: larger text makes the passage bigger (${font}px)`, font >= 46);
    await page.close();
  }

  check('no requests to the internet while playing', outside.length === 0, outside.join(', '));
} finally {
  await browser.close();
  server.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
