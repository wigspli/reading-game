// Seeded randomness, so the same pack always makes the same quiz.

// Turn text (like a pack id) into a 32-bit number.
export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// A small, fast random number generator that always gives the same
// numbers for the same seed. Returns numbers from 0 up to (not including) 1.
export function makeRandom(seedText) {
  let a = hashString(String(seedText));
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function pickSome(list, count, random) {
  return shuffle(list, random).slice(0, count);
}

// Decide which letter holds the correct answer for each question.
//
// slots: one entry per question, in quiz order.
//   { size: 4 }   the tool picks the spot (size = number of choices)
//   { fixed: 1 }  the spot is already set (for example, sort columns)
//
// Rules:
//   - letters stay roughly balanced (no letter gets more than 2 ahead of another)
//   - never 3 correct answers in a row at the same letter
//   - otherwise random, so students can't predict the pattern
export function assignPositions(slots, random) {
  const counts = [0, 0, 0, 0, 0, 0];
  const history = [];
  return slots.map((slot, index) => {
    let pick;
    if (slot.fixed !== undefined) {
      pick = slot.fixed;
    } else {
      let options = Array.from({ length: slot.size }, (_, i) => i);
      const avoid = new Set();
      const [a, b] = history.slice(-2);
      if (history.length >= 2 && a === b) avoid.add(a);
      // Look ahead at spots that are already set, so they can't make a run of 3.
      const next = slots[index + 1]?.fixed;
      const after = slots[index + 2]?.fixed;
      if (next !== undefined && next === b) avoid.add(next);
      if (next !== undefined && next === after) avoid.add(next);
      const allowed = options.filter(o => !avoid.has(o));
      if (allowed.length) options = allowed;
      const low = Math.min(...options.map(o => counts[o]));
      const candidates = options.filter(o => counts[o] <= low + 1);
      // Letters that are behind get picked a little more often.
      const behind = candidates.filter(o => counts[o] === low);
      const pool = random() < 0.6 ? behind : candidates;
      pick = pool[Math.floor(random() * pool.length)];
    }
    counts[pick] += 1;
    history.push(pick);
    return pick;
  });
}

// Put cards in an order where the same group never comes up 3 times in a
// row (when that's possible). groupOf(card) names the card's group.
export function spreadOut(cards, groupOf, random) {
  const left = shuffle(cards, random);
  const out = [];
  while (left.length) {
    const [a, b] = out.slice(-2).map(groupOf);
    const blocked = out.length >= 2 && a === b ? a : null;
    // Prefer the group with the most cards left, so no group gets stuck at the end.
    const remaining = new Map();
    for (const c of left) remaining.set(groupOf(c), (remaining.get(groupOf(c)) || 0) + 1);
    const groups = [...remaining.keys()].filter(g => g !== blocked);
    const pool = groups.length ? groups : [...remaining.keys()];
    const most = Math.max(...pool.map(g => remaining.get(g)));
    const choices = pool.filter(g => remaining.get(g) === most);
    const group = choices[Math.floor(random() * choices.length)];
    const i = left.findIndex(c => groupOf(c) === group);
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}
