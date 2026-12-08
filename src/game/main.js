// The reading game. Everything runs in the browser. Nothing is saved,
// nothing is sent anywhere, and no names are ever asked for.

import './fonts.css';
import './styles.css';
import { packs, packById } from './packs.js';
import {
  COURSE_NAMES,
  ROUNDS,
  buildRound,
  checkAnswer,
  isLastItem,
  missedItems,
  newBoardGame,
  newSoloGame,
  nextIsAttachedBonus,
  recordAnswer,
  revealAnswer,
  roundSize,
  score,
  shuffled,
  timeUp,
  undoLastPoint,
  winner,
} from './logic.js';
import { icon } from './icons.js';
import { attr, esc, todayText } from './ui.js';
import { readAloud, speechAvailable, stopReading } from './speech.js';
import { evidenceFeedback, evidenceView } from './rounds/evidence.js';
import { headlineFeedback, headlineView, vocabFeedback, vocabView } from './rounds/choices.js';
import { newSortWork, placeCard, sortChoice, sortFeedback, sortView } from './rounds/sort.js';

const app = document.getElementById('app');

const settings = {
  course: null,
  packId: null,
  mode: null, // 'board' or 'device'
  round: 'mix',
  count: 10,
  readAloud: false,
  bigText: false,
  timer: 0, // seconds per item, 0 = off (board mode only)
};

let screen = 'course';
let game = null;
let solo = null; // device mode: scores from the first try and the latest retry
let timer = { handle: null, deadline: 0, itemKey: null };
let endConfirm = 0;

// ---------------------------------------------------------------------------
// Helpers

function currentPack() {
  return packById(settings.packId);
}

function currentItem() {
  return game ? game.items[game.index] : null;
}

function go(next) {
  screen = next;
  render();
  window.scrollTo(0, 0);
}

function toast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function choiceButton(action, value, label, selected, extra = '') {
  return `<button class="choice ${selected ? 'selected' : ''}" data-action="${action}" data-value="${attr(value)}" aria-pressed="${selected}" ${extra}>
    <span class="choice-mark" aria-hidden="true">${selected ? icon('check') : ''}</span><span>${label}</span>
  </button>`;
}

function backButton(to) {
  return `<button class="back" data-action="back" data-value="${to}">${icon('back')}<span>Back</span></button>`;
}

// ---------------------------------------------------------------------------
// Home screens: course, then pack, then mode, then options

function homeShell(step, title, body, back) {
  return `<main class="home">
    <header class="home-top">
      ${back ? backButton(back) : '<span></span>'}
      <span class="home-brand">${icon('search')}<span>Evidence Hunt</span></span>
      <span class="home-step">Step ${step} of 4</span>
    </header>
    <h1>${title}</h1>
    ${body}
  </main>`;
}

function courseScreen() {
  const courses = [...new Set(packs.map(p => p.course))];
  if (!courses.length) {
    return homeShell(1, 'No packs yet', '<p class="note">Add a pack to the packs folder, then build the game again.</p>');
  }
  const buttons = courses
    .map(c => `<button class="big-choice" data-action="course" data-value="${c}">
        <span class="big-choice-title">${esc(COURSE_NAMES[c] || c)}</span>
        <span class="big-choice-sub">${packs.filter(p => p.course === c).length} lesson${packs.filter(p => p.course === c).length === 1 ? '' : 's'}</span>
      </button>`)
    .join('');
  return homeShell(1, 'Pick your class', `<div class="big-choices">${buttons}</div>`);
}

function packScreen() {
  const list = packs.filter(p => p.course === settings.course);
  const buttons = list
    .map(p => {
      const n = roundSize(p, 'mix');
      return `<button class="big-choice" data-action="pack" data-value="${p.id}">
        <span class="big-choice-title">${esc(p.title)}</span>
        <span class="big-choice-sub">${n} item${n === 1 ? '' : 's'} to play</span>
      </button>`;
    })
    .join('');
  return homeShell(2, 'Pick a lesson', `<div class="big-choices">${buttons}</div>`, 'course');
}

function modeScreen() {
  return homeShell(
    3,
    'How are you playing?',
    `<div class="big-choices two">
      <button class="big-choice mode" data-action="mode" data-value="board">
        ${icon('board', 'mode-icon')}
        <span class="big-choice-title">Smart Board</span>
        <span class="big-choice-sub">Whole class. Two teams take turns.</span>
      </button>
      <button class="big-choice mode" data-action="mode" data-value="device">
        ${icon('laptop', 'mode-icon')}
        <span class="big-choice-title">Chromebook</span>
        <span class="big-choice-sub">On my own, at my own pace.</span>
      </button>
    </div>`,
    'pack'
  );
}

function optionsScreen() {
  const pack = currentPack();
  const available = roundSize(pack, settings.round);
  const roundButtons = [
    choiceButton('round', 'mix', 'Mix of rounds', settings.round === 'mix'),
    ...ROUNDS.map(r =>
      r.ready
        ? choiceButton('round', r.id, esc(r.name), settings.round === r.id)
        : `<button class="choice" disabled><span class="choice-mark"></span><span>${esc(r.name)} <em>(coming soon)</em></span></button>`
    ),
  ].join('');
  const countButtons = [5, 10]
    .filter(n => n < available)
    .map(n => choiceButton('count', n, `${n}`, settings.count === n))
    .concat(choiceButton('count', 'all', `All (${available})`, settings.count === 'all' || settings.count >= available))
    .join('');
  const onOff = (action, value) =>
    choiceButton(action, 'off', 'Off', !value) + choiceButton(action, 'on', 'On', value);
  const timerButtons = [0, 30, 60, 90]
    .map(s => choiceButton('timer', s, s ? `${s} sec` : 'Off', settings.timer === s))
    .join('');

  return homeShell(
    4,
    esc(pack.title),
    `<section class="option-group"><h2>Rounds</h2><div class="choices">${roundButtons}</div></section>
     <section class="option-group"><h2>How many items?</h2><div class="choices">${countButtons}</div></section>
     <details class="teacher-settings">
       <summary>${icon('flag')}<span>Teacher settings</span></summary>
       <div class="option-row"><h3>Read-aloud button</h3><div class="choices">${onOff('readAloud', settings.readAloud)}</div></div>
       <div class="option-row"><h3>Larger text</h3><div class="choices">${onOff('bigText', settings.bigText)}</div></div>
       ${settings.mode === 'board' ? `<div class="option-row"><h3>Timer for each item</h3><div class="choices">${timerButtons}</div></div>` : ''}
     </details>
     <button class="start" data-action="start" ${available ? '' : 'disabled'}>${icon('play')}<span>Start</span></button>`,
    'mode'
  );
}

// ---------------------------------------------------------------------------
// Playing

function teamChip(team, active) {
  return `<span class="team-chip ${active ? 'active' : ''}">${icon(team.icon)}<span class="team-name">${esc(team.name)}</span><span class="team-score">${team.score}</span></span>`;
}

function timerText() {
  if (!settings.timer || settings.mode !== 'board') return '';
  const left = Math.max(0, Math.ceil((timer.deadline - Date.now()) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

const VIEWS = { evidence: evidenceView, headline: headlineView, vocab: vocabView, sort: sortView };
const FEEDBACK = { evidence: evidenceFeedback, headline: headlineFeedback, vocab: vocabFeedback, sort: sortFeedback };

// Each item gets fresh "work" (shuffled choices, card spots) when it starts.
function ensureWork(item) {
  const key = `${game.attempt || 1}:${game.index}:${item.id}`;
  if (game.work && game.work.key === key) return game.work;
  let work = { key };
  if (item.type === 'headline' || item.type === 'vocab') {
    work.choices = shuffled([item.correct.text, ...item.wrong.map(w => w.text)]);
  } else if (item.type === 'sort') {
    work = { key, ...newSortWork(item) };
  }
  game.work = work;
  return work;
}

function feedbackHtml(item) {
  const f = FEEDBACK[item.type](item, game.answer);
  const mark = f.kind === 'right' ? icon('check') : f.kind === 'wrong' ? icon('x') : icon('eye');
  const points = game.mode === 'board' && game.answer.correct ? `<span class="points">${icon('star')}+1 point for ${esc(game.teams[game.turn].name)}</span>` : '';
  return `<div class="feedback ${f.kind}" role="status">
      <div class="feedback-head">${mark}<span>${esc(f.headline)}</span>${points}</div>
      ${f.why ? `<div class="feedback-why">${esc(f.why)}</div>` : ''}
    </div>`;
}

function playScreen() {
  const pack = currentPack();
  const item = currentItem();
  const work = ensureWork(item);
  const parts = VIEWS[item.type](item, pack, game.answer, work, {
    readAloud: settings.readAloud && speechAvailable(),
    board: game.mode === 'board',
  });
  const progress = `Item ${game.index + 1} of ${game.items.length}`;
  const instruction = `<div class="instruction">${parts.instruction}</div>`;
  const message = game.answer ? feedbackHtml(item) : instruction;
  const bonus = !!game.attached[game.index];

  if (game.mode === 'board') {
    const team = game.teams[game.turn];
    return `<div class="board-frame"><div class="board" data-screen="play" data-type="${item.type}">
      <div class="stage">
        <header class="topbar">
          <div class="turn-banner">${icon(team.icon)}<span>${esc(team.name)}'s ${bonus ? 'bonus' : 'turn'}</span></div>
          <div class="topbar-mid">
            <span class="progress">${progress}</span>
            ${parts.readButton}
            ${settings.timer && !game.answer ? `<span class="timer" data-timer>${icon('clock')}<span class="timer-text">${timerText()}</span></span>` : ''}
          </div>
          <div class="scores">${game.teams.map((t, i) => teamChip(t, i === game.turn)).join('')}</div>
        </header>
        ${parts.top}
        ${parts.body}
        <footer class="bottombar">${parts.action}<div class="message">${message}</div></footer>
      </div>
      ${teacherRail()}
    </div></div>`;
  }

  return `<main class="device" data-screen="play" data-type="${item.type}">
    <header class="device-top">
      <button class="small-btn" data-action="quit">${icon('home')}<span>Home</span></button>
      <span class="progress">${progress}</span>
      <span class="device-score">${icon('star')}<span>Score: ${score(game)}</span></span>
    </header>
    ${parts.top}
    ${item.type === 'evidence' ? '' : parts.readButton ? `<div class="device-read">${parts.readButton}</div>` : ''}
    ${parts.body}
    ${parts.action ? `<div class="device-action">${parts.action}</div>` : ''}
    ${game.answer
      ? `<div class="answer-bar"><div class="message">${message}</div><button class="next-big" data-action="next">${isLastItem(game) ? 'See my score' : 'Next'}${icon('arrow')}</button></div>`
      : `<div class="message">${message}</div>`}
  </main>`;
}

function teacherRail() {
  const answered = !!(game && game.answer);
  const onScores = screen === 'scores';
  const nextEnabled = answered || onScores;
  const btn = (action, iconName, label, enabled = true) =>
    `<button class="rail-btn" data-action="${action}" ${enabled ? '' : 'disabled'}>${icon(iconName)}<span>${label}</span></button>`;
  return `<nav class="rail" aria-label="Teacher controls">
    <div class="rail-title">Teacher</div>
    ${btn(onScores ? 'start-turn' : 'next', 'next', 'Next', nextEnabled)}
    ${btn('reveal', 'eye', 'Reveal', !answered && !onScores)}
    ${btn('undo', 'undo', 'Undo point', !!(game && game.awards.length))}
    ${btn('skip', 'skip', 'Skip', !onScores)}
    ${btn('end', 'flag', endConfirm > Date.now() ? 'Tap again' : 'End game')}
  </nav>`;
}

function scoresScreen() {
  const nextTeam = game.teams[1 - game.turn];
  const left = game.items.length - game.index - 1;
  return `<div class="board-frame"><div class="board" data-screen="scores">
    <div class="stage scores-stage">
      <h1 class="scores-title">Score</h1>
      <div class="score-panels">
        ${game.teams
          .map(t => `<div class="score-panel ${t === nextTeam ? 'up-next' : ''}">
            ${icon(t.icon, 'panel-icon')}
            <div class="panel-name">${esc(t.name)}</div>
            <div class="panel-score">${t.score}</div>
            ${t === nextTeam ? `<div class="panel-next">${icon('arrow')}<span>Up next</span></div>` : '<div class="panel-next"></div>'}
          </div>`)
          .join('')}
      </div>
      <div class="scores-left">${left} item${left === 1 ? '' : 's'} left</div>
      <button class="start" data-action="start-turn">${icon(nextTeam.icon)}<span>Start ${esc(nextTeam.name)}'s turn</span></button>
    </div>
    ${teacherRail()}
  </div></div>`;
}

function cheer(got, total) {
  if (got === total) return 'Perfect!';
  if (got / total >= 0.7) return 'Great work!';
  if (got / total >= 0.4) return 'Good effort!';
  return 'Keep practicing!';
}

function endScreen() {
  const pack = currentPack();
  if (game.mode === 'board') {
    const win = winner(game);
    return `<div class="board-frame"><div class="board" data-screen="end">
      <div class="stage end-stage">
        ${win ? icon(win.icon, 'end-icon') : icon('star', 'end-icon')}
        <h1 class="end-title">${win ? `${esc(win.name)} wins!` : "It's a tie!"}</h1>
        <div class="score-panels small">
          ${game.teams.map(t => `<div class="score-panel">${icon(t.icon, 'panel-icon')}<div class="panel-name">${esc(t.name)}</div><div class="panel-score">${t.score}</div></div>`).join('')}
        </div>
        <div class="end-buttons">
          <button class="start" data-action="again">${icon('play')}<span>Play again</span></button>
          <button class="start secondary" data-action="home">${icon('home')}<span>Home</span></button>
        </div>
      </div>
    </div></div>`;
  }

  const total = game.items.length;
  const got = score(game);
  const missed = missedItems(game);
  const first = solo.first;
  const retry = solo.retry;
  return `<main class="device end-device" data-screen="end">
    <h1 class="end-title">${cheer(got, total)} You got ${got} out of ${total}.</h1>
    <section class="teacher-card" aria-label="Show your teacher">
      <div class="teacher-card-head">${icon('flag')}<span>Show your teacher</span></div>
      <div class="teacher-card-row"><span>Lesson</span><strong>${esc(pack.title)}</strong></div>
      <div class="teacher-card-row"><span>Class</span><strong>${esc(COURSE_NAMES[pack.course] || pack.course)}</strong></div>
      <div class="teacher-card-row"><span>First try</span><strong class="big-score">${first.score} of ${first.total}</strong></div>
      ${retry ? `<div class="teacher-card-row"><span>Retry</span><strong class="big-score">${retry.score} of ${retry.total}</strong></div>` : ''}
      <div class="teacher-card-row"><span>Date</span><strong>${esc(todayText())}</strong></div>
    </section>
    <div class="end-buttons">
      ${missed.length ? `<button class="start" data-action="retry">${icon('undo')}<span>Try the ${missed.length} I missed</span></button>` : ''}
      <button class="start secondary" data-action="again">${icon('play')}<span>Play again</span></button>
      <button class="start secondary" data-action="home">${icon('home')}<span>Home</span></button>
    </div>
  </main>`;
}

// ---------------------------------------------------------------------------
// Drawing the screen

function render() {
  stopReading();
  document.body.className = [settings.mode ? `mode-${settings.mode}` : '', settings.bigText ? 'big-text' : ''].join(' ').trim();
  let html;
  if (screen === 'course') html = courseScreen();
  else if (screen === 'pack') html = packScreen();
  else if (screen === 'mode') html = modeScreen();
  else if (screen === 'options') html = optionsScreen();
  else if (screen === 'play') {
    startClockForItem();
    html = playScreen();
  }
  else if (screen === 'scores') html = scoresScreen();
  else html = endScreen();
  app.innerHTML = html;
  document.body.classList.toggle('on-board', !!app.querySelector('.board'));
  scaleBoard();
  if (screen === 'play') {
    fitAreas();
    manageTimer();
    if (game.answer && game.mode === 'device') {
      // Keep the proof sentence in view above the answer bar.
      const proof = app.querySelector('.proof');
      const bar = app.querySelector('.answer-bar');
      if (proof && bar) {
        const top = proof.getBoundingClientRect().top;
        const bottom = proof.getBoundingClientRect().bottom;
        const limit = window.innerHeight - bar.offsetHeight - 12;
        if (bottom > limit) window.scrollBy({ top: bottom - limit });
        else if (top < 0) window.scrollBy({ top: top - 12 });
      }
    }
  } else {
    clearTimer();
  }
}

// The board is laid out at 1920 x 1080 and scaled to fit the screen.
function scaleBoard() {
  const board = app.querySelector('.board');
  if (!board) return;
  const scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  document.documentElement.style.setProperty('--scale', String(scale));
}

// Make the reading text as big as it can be while it still fits, but never
// smaller than the back-row minimum for that kind of text.
function fitAreas() {
  for (const area of app.querySelectorAll('.board .fit-area')) {
    const bump = settings.bigText ? 8 : 0;
    const max = Number(area.dataset.fitMax) + bump;
    const min = Number(area.dataset.fitMin) + (settings.bigText ? 6 : 0);
    let size = max;
    area.style.setProperty('--fit-size', `${size}px`);
    while (area.scrollHeight > area.clientHeight + 1 && size > min) {
      size -= 1;
      area.style.setProperty('--fit-size', `${size}px`);
    }
    area.classList.toggle('too-long', area.scrollHeight > area.clientHeight + 1);
  }
}

window.addEventListener('resize', () => {
  scaleBoard();
});

// ---------------------------------------------------------------------------
// Timer (board mode, off unless the teacher turns it on)

function clearTimer() {
  if (timer.handle) clearInterval(timer.handle);
  timer.handle = null;
}

// Each new item gets a fresh clock.
function startClockForItem() {
  const key = `${game.index}:${game.results.length}`;
  if (timer.itemKey !== key) {
    timer.itemKey = key;
    timer.deadline = Date.now() + settings.timer * 1000;
  }
}

function manageTimer() {
  clearTimer();
  if (game.mode !== 'board' || !settings.timer || game.answer) return;
  timer.handle = setInterval(() => {
    const el = app.querySelector('.timer-text');
    if (el) el.textContent = timerText();
    if (Date.now() >= timer.deadline && !game.answer) {
      clearTimer();
      timeUp(game, checkAnswer);
      render();
    }
  }, 250);
}

// ---------------------------------------------------------------------------
// Actions

function startGame() {
  const pack = currentPack();
  const { items, attached } = buildRound(pack, settings.round, settings.count);
  game = settings.mode === 'board' ? newBoardGame(items, attached) : newSoloGame(items, 1, attached);
  solo = settings.mode === 'device' ? { first: null, retry: null } : null;
  timer.itemKey = null;
  go('play');
}

function finishSolo() {
  const result = { score: score(game), total: game.items.length };
  if (game.attempt === 1) solo.first = result;
  else solo.retry = result;
  go('end');
}

function next() {
  if (!game.answer) return;
  if (game.mode === 'device') {
    if (isLastItem(game)) return finishSolo();
    game.index += 1;
    game.answer = null;
    return go('play');
  }
  if (isLastItem(game)) return go('end');
  // A bonus word right after a headline stays with the same team.
  if (nextIsAttachedBonus(game)) {
    game.index += 1;
    game.answer = null;
    return go('play');
  }
  go('scores');
}

function startTurn() {
  game.index += 1;
  game.turn = 1 - game.turn;
  game.answer = null;
  go('play');
}

const actions = {
  back: el => go(el.dataset.value),
  course: el => {
    settings.course = el.dataset.value;
    go('pack');
  },
  pack: el => {
    settings.packId = el.dataset.value;
    go('mode');
  },
  mode: el => {
    settings.mode = el.dataset.value;
    if (settings.mode === 'device') settings.timer = 0;
    go('options');
  },
  round: el => {
    settings.round = el.dataset.value;
    render();
  },
  count: el => {
    settings.count = el.dataset.value === 'all' ? 'all' : Number(el.dataset.value);
    render();
  },
  readAloud: el => {
    settings.readAloud = el.dataset.value === 'on';
    render();
    app.querySelector('.teacher-settings')?.setAttribute('open', '');
  },
  bigText: el => {
    settings.bigText = el.dataset.value === 'on';
    render();
    app.querySelector('.teacher-settings')?.setAttribute('open', '');
  },
  timer: el => {
    settings.timer = Number(el.dataset.value);
    render();
    app.querySelector('.teacher-settings')?.setAttribute('open', '');
  },
  start: () => startGame(),
  pick: el => {
    if (game.answer) return;
    const choice = el.dataset.choice === 'none' ? 'none' : Number(el.dataset.choice);
    recordAnswer(game, choice, checkAnswer);
    render();
  },
  choose: el => {
    if (game.answer) return;
    recordAnswer(game, game.work.choices[Number(el.dataset.index)], checkAnswer);
    render();
  },
  card: el => {
    if (game.answer) return;
    const card = Number(el.dataset.card);
    game.work.selected = game.work.selected === card ? null : card;
    render();
  },
  drop: el => {
    if (game.answer) return;
    if (game.work.selected === null) {
      toast('Tap a card first. Then tap where it goes.');
      return;
    }
    placeCard(currentItem(), game.work, game.work.selected, el.dataset.target);
    game.work.selected = null;
    render();
  },
  'check-sort': () => {
    if (game.answer) return;
    recordAnswer(game, sortChoice(currentItem(), game.work), checkAnswer);
    render();
  },
  read: () => {
    const buttons = [...app.querySelectorAll('[data-say]')];
    const sentences = buttons.map(b => ({ text: b.dataset.say }));
    const readBtn = app.querySelector('.read-aloud');
    if (readBtn?.classList.contains('reading-now')) {
      stopReading();
      buttons.forEach(b => b.classList.remove('reading'));
      readBtn.classList.remove('reading-now');
      readBtn.querySelector('span').textContent = 'Read aloud';
      return;
    }
    readBtn?.classList.add('reading-now');
    if (readBtn) readBtn.querySelector('span').textContent = 'Stop';
    readAloud(sentences.map(s => s.text), {
      onSentence: i => buttons.forEach((b, j) => b.classList.toggle('reading', i === j)),
      onDone: () => {
        buttons.forEach(b => b.classList.remove('reading'));
        readBtn?.classList.remove('reading-now');
        if (readBtn) readBtn.querySelector('span').textContent = 'Read aloud';
      },
    });
  },
  next: () => next(),
  'start-turn': () => startTurn(),
  reveal: () => {
    if (game.answer) return;
    revealAnswer(game, checkAnswer);
    render();
  },
  undo: () => {
    const team = undoLastPoint(game);
    render();
    if (team) toast(`Took back 1 point from ${team.name}.`);
  },
  skip: () => {
    if (!game.answer) game.results.push({ itemId: currentItem().id, item: currentItem(), correct: false, skipped: true });
    if (isLastItem(game)) return go('end');
    game.index += 1;
    game.answer = null;
    go('play');
  },
  end: () => {
    if (endConfirm > Date.now()) {
      endConfirm = 0;
      return go('end');
    }
    endConfirm = Date.now() + 3000;
    render();
    setTimeout(() => {
      if (endConfirm && endConfirm <= Date.now() && (screen === 'play' || screen === 'scores')) render();
    }, 3100);
  },
  again: () => startGame(),
  retry: () => {
    game = newSoloGame(shuffled(missedItems(game)), 2);
    go('play');
  },
  home: () => {
    game = null;
    go('course');
  },
  quit: el => {
    if (el.dataset.confirm === 'yes') {
      game = null;
      return go('course');
    }
    el.dataset.confirm = 'yes';
    el.querySelector('span').textContent = 'Tap again to leave';
    setTimeout(() => {
      if (el.isConnected) {
        el.dataset.confirm = '';
        el.querySelector('span').textContent = 'Home';
      }
    }, 3000);
  },
};

// ---------------------------------------------------------------------------
// Dragging cards in Sort It. Tapping a card and then a spot always works too,
// so dragging is just a bonus for screens where it works well.

let drag = null;
let afterDrag = null; // the one stray click a drag can cause

app.addEventListener('pointerdown', event => {
  const card = event.target.closest('[data-drag]');
  if (!card || !game || game.answer || screen !== 'play') return;
  drag = { card: Number(card.dataset.drag), el: card, x: event.clientX, y: event.clientY, id: event.pointerId, active: false, over: null };
});

window.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.id) return;
  if (!drag.active) {
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 12) return;
    drag.active = true;
    const box = drag.el.getBoundingClientRect();
    const scale = app.querySelector('.board') ? Number(getComputedStyle(document.documentElement).getPropertyValue('--scale')) || 1 : 1;
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.textContent = drag.el.querySelector('.text').textContent;
    ghost.style.fontSize = `${parseFloat(getComputedStyle(drag.el).fontSize) * scale}px`;
    ghost.style.width = `${box.width}px`;
    drag.offsetX = drag.x - box.left;
    drag.offsetY = drag.y - box.top;
    drag.ghost = ghost;
    document.body.appendChild(ghost);
    drag.el.classList.add('drag-source');
  }
  drag.ghost.style.left = `${event.clientX - drag.offsetX}px`;
  drag.ghost.style.top = `${event.clientY - drag.offsetY}px`;
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-action="drop"]') || null;
  if (drag.over && drag.over !== target) drag.over.classList.remove('drop-hover');
  if (target) target.classList.add('drop-hover');
  drag.over = target;
});

function endDrag(event, cancelled) {
  if (!drag || event.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (!d.active) return; // It was a tap. The click handler takes care of it.
  d.ghost.remove();
  d.el.classList.remove('drag-source');
  d.over?.classList.remove('drop-hover');
  // The browser may send one "click" right after the drag ends, on the card or
  // the spot. Ignore only that one, so the next real tap always works.
  afterDrag = { until: Date.now() + 300, els: [d.el, d.over].filter(Boolean) };
  if (cancelled || !d.over || game.answer) return;
  placeCard(currentItem(), game.work, d.card, d.over.dataset.target);
  game.work.selected = null;
  render();
}

window.addEventListener('pointerup', event => endDrag(event, false));
window.addEventListener('pointercancel', event => endDrag(event, true));

app.addEventListener('click', event => {
  if (afterDrag && Date.now() < afterDrag.until && afterDrag.els.some(x => x.contains(event.target))) {
    afterDrag = null;
    return;
  }
  const el = event.target.closest('[data-action]');
  if (!el || el.disabled || !app.contains(el)) return;
  const action = actions[el.dataset.action];
  if (action) action(el);
});

render();
