// Small text helpers shared by the pack reader, the checker, and the tools.

// Clean up one raw line from a pasted file: invisible characters from
// Google Docs, non-breaking spaces, tabs, and trailing spaces.
export function cleanLine(raw) {
  return String(raw)
    .replace(/[​-‍⁠﻿]/g, '')
    .replace(/[   \t]/g, ' ')
    .replace(/\s+$/, '');
}

// Collapse runs of spaces inside a value.
export function cleanValue(value) {
  return String(value).replace(/\s+/g, ' ').trim();
}

// Em dash, horizontal bar, double hyphen, or a spaced en dash.
export const LONG_DASH = /—|―|--|\s–\s/;

// Lowercase, drop punctuation and possessive 's, collapse spaces.
export function normalize(text) {
  return String(text)
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/'s\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function tokens(text) {
  const n = normalize(text);
  return n ? n.split(' ') : [];
}

// A very light word stemmer, so "protecting" matches "protect".
export function stem(word) {
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('ied')) return word.slice(0, -3) + 'y';
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

export const STOPWORDS = new Set(
  `a an the and or but nor of to in on at by for with from into onto as is was were are
  be been being am it its this that these those he she they them his her hers their theirs
  we us our you your i me my mine not no yes so than then there here what which who whom
  whose when where why how all any each every some such one two very more most much many
  can could would should will shall may might must do does did done have has had having
  about over under after before up down out off just also only own same too other others
  make made makes used use uses using like said says say become became because while
  whole part parts kind kinds thing things way ways`.split(/\s+/).filter(Boolean)
);

// Important words in a piece of text: 4+ letters, not a common word, stemmed.
export function keywords(text) {
  return [...new Set(tokens(text).filter(w => w.length >= 4 && !STOPWORDS.has(w)).map(stem))];
}

// Longest run of words two texts share, in order.
export function longestCommonRun(a, b) {
  const x = tokens(a);
  const y = tokens(b);
  let best = 0;
  let bestEnd = 0;
  let prev = new Array(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i++) {
    const cur = new Array(y.length + 1).fill(0);
    for (let j = 1; j <= y.length; j++) {
      if (x[i - 1] === y[j - 1]) {
        cur[j] = prev[j - 1] + 1;
        if (cur[j] > best) {
          best = cur[j];
          bestEnd = i;
        }
      }
    }
    prev = cur;
  }
  return { length: best, words: x.slice(bestEnd - best, bestEnd) };
}

const ABBREVIATIONS = new Set([
  'mr', 'mrs', 'ms', 'dr', 'st', 'jr', 'sr', 'vs', 'etc', 'gen', 'gov', 'pres', 'rev',
  'sgt', 'capt', 'col', 'lt', 'mt', 'ft', 'no', 'u.s', 'b.c', 'a.d', 'b.c.e', 'c.e',
  'e.g', 'i.e', 'u.s.a', 'washington, d.c', 'd.c',
]);

// True when a line probably holds two or more sentences.
export function looksLikeMoreThanOneSentence(text) {
  const re = /[.!?]["”’)\]]*\s+(?=["“‘(\[]?[A-Z0-9])/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const before = text.slice(0, m.index);
    const word = (before.match(/(\S+)$/) || [''])[0].replace(/^["“‘(]+/, '').toLowerCase();
    if (/^[a-z]$/.test(word)) continue; // an initial, like "George W. Bush"
    if (ABBREVIATIONS.has(word)) continue;
    return true;
  }
  return false;
}

// Straight quotes become curly quotes, which read better on a big screen.
export function smartQuotes(text) {
  return String(text)
    .replace(/(^|[\s([{\u2014-])"/g, '$1\u201C')
    .replace(/"/g, '\u201D')
    .replace(/(^|[\s([{])'/g, '$1\u2018')
    .replace(/'/g, '\u2019');
}

export function wordCount(text) {
  return String(text).trim().split(/\s+/).filter(Boolean).length;
}

function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[a.length][b.length];
}

// The closest allowed word, if one is close enough to be a typo.
export function closest(word, options) {
  let best = null;
  let bestDistance = Infinity;
  for (const option of options) {
    const d = editDistance(word, option);
    if (d < bestDistance) {
      best = option;
      bestDistance = d;
    }
  }
  const limit = word.length <= 4 ? 1 : 2;
  return bestDistance <= limit ? best : null;
}
