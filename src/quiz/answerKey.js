// Teacher answer key: one printable page per version, in a Century
// Gothic look-alike (TeX Gyre Adventor).

import { fontFaceCss } from './fonts.js';
import { SPED_VERSION_NAME } from './build.js';

const esc = s =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function shorten(text, max) {
  const t = String(text).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(' ')) + '...';
}

function page(version, quiz) {
  const n = version.questions.length;
  // Shrink the type a little for long quizzes so each version fits on one page.
  const size = n <= 15 ? 11 : n <= 22 ? 9.5 : n <= 30 ? 8 : 7;
  const heading = version.key === 'sped'
    ? `SPED version <span class="note">(students see "${esc(SPED_VERSION_NAME)}")</span>`
    : 'Regular version';
  return `<section class="page" style="font-size:${size}pt">
  <h1>Answer Key</h1>
  <div class="meta"><strong>${esc(version.formTitle)}</strong></div>
  <div class="meta">${heading} &nbsp;|&nbsp; ${n} questions &nbsp;|&nbsp; ${version.questions.reduce((s, q) => s + q.points, 0)} points</div>
  <table>
    <thead><tr><th class="num">#</th><th>Question</th><th>Correct answer</th><th class="letter">Letter</th></tr></thead>
    <tbody>
${version.questions
  .map(q => `      <tr><td class="num">${q.number}</td><td>${esc(shorten(q.title, 95))}</td><td>${esc(shorten(q.correctText, 70))}</td><td class="letter">${q.letter}</td></tr>`)
  .join('\n')}
    </tbody>
  </table>
  <div class="letters">Letter count: ${countLetters(version)}</div>
</section>`;
}

function countLetters(version) {
  const counts = {};
  for (const q of version.questions) counts[q.letter] = (counts[q.letter] || 0) + 1;
  return Object.keys(counts).sort().map(k => `${k} = ${counts[k]}`).join(', ');
}

export function answerKeyHtml(quiz) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Answer key: ${esc(quiz.title)}</title>
<style>
${fontFaceCss()}
@page { size: letter; margin: 0.6in; }
* { box-sizing: border-box; }
body { margin: 0; font-family: 'TeX Gyre Adventor', 'Century Gothic', sans-serif; color: #000; }
.page { page-break-after: always; break-after: page; }
.page:last-child { page-break-after: auto; break-after: auto; }
h1 { font-size: 2.2em; margin: 0 0 0.2em; }
.meta { font-size: 1.1em; margin-bottom: 0.25em; }
.note { font-weight: 400; }
table { width: 100%; border-collapse: collapse; margin-top: 1em; }
th, td { border: 1.5px solid #000; padding: 0.45em 0.6em; text-align: left; vertical-align: top; }
th { font-weight: 700; border-bottom: 3px solid #000; }
tbody tr:nth-child(even) td { background: #fff; }
.num { width: 2.6em; text-align: center; }
.letter { width: 4.4em; text-align: center; font-weight: 700; font-size: 1.25em; }
.letters { margin-top: 0.8em; font-size: 0.95em; }
</style>
</head>
<body>
${page(quiz.regular, quiz)}
${page(quiz.sped, quiz)}
</body>
</html>`;
}
