#!/usr/bin/env node
// npm run quiz -- packs/ss6-qin-han.md
//
// Makes, in output/<pack-id>/:
//   quiz.gs                Google Apps Script that builds both Google Forms
//   quiz-preview.txt       both quizzes as plain text, for a quick read
//   study-cards.pdf        all study cards, for Google Classroom
//   cards/card-01.png ...  one picture per card, for your slide deck
//   answer-key.pdf         page 1 = regular, page 2 = SPED

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { checkPack } from '../pack/index.js';
import { formatProblems } from '../pack/preview.js';
import { buildQuiz } from '../quiz/build.js';
import { buildCards, cardsHtml } from '../quiz/cards.js';
import { answerKeyHtml } from '../quiz/answerKey.js';
import { generateGs } from '../quiz/gs.js';
import { quizText } from '../quiz/textPreview.js';
import { renderAll } from '../quiz/render.js';

const files = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!files.length) {
  console.log('Tell me which pack to use, like this:\n  npm run quiz -- packs/ss6-qin-han.md');
  process.exit(1);
}

let failed = false;
for (const file of files) {
  if (!existsSync(file)) {
    console.log(`I can't find "${file}". Check the spelling, and that the file is in the packs folder.`);
    failed = true;
    continue;
  }
  const { pack, problems, errors } = checkPack(readFileSync(file, 'utf8'), { fileName: file });
  if (errors.length) {
    console.log(`\n${file} has errors, so I stopped. Fix these, then run the quiz command again:\n`);
    console.log(formatProblems(problems));
    failed = true;
    continue;
  }
  if (!pack.items.some(i => i.quiz)) {
    console.log(`\n${file} has no items on the quiz. Add "quiz: yes" to the items you want.`);
    failed = true;
    continue;
  }

  const quiz = buildQuiz(pack);
  const cards = buildCards(pack);
  const dir = path.join('output', pack.id);
  const cardDir = path.join(dir, 'cards');
  rmSync(cardDir, { recursive: true, force: true });
  mkdirSync(cardDir, { recursive: true });

  const out = {
    gs: path.join(dir, 'quiz.gs'),
    text: path.join(dir, 'quiz-preview.txt'),
    cardsPdf: path.join(dir, 'study-cards.pdf'),
    cardsHtml: path.join(dir, 'study-cards.html'),
    answerKeyPdf: path.join(dir, 'answer-key.pdf'),
    answerKeyHtml: path.join(dir, 'answer-key.html'),
    cardPng: n => path.join(cardDir, `card-${String(n).padStart(2, '0')}.png`),
  };

  writeFileSync(out.gs, generateGs(quiz, cards));
  writeFileSync(out.text, quizText(quiz));
  const cardsPage = cardsHtml(cards, pack);
  const answerKeyPage = answerKeyHtml(quiz);
  writeFileSync(out.cardsHtml, cardsPage);
  writeFileSync(out.answerKeyHtml, answerKeyPage);

  const rendered = await renderAll({ cardsPage, answerKeyPage, cardCount: cards.length, out });

  console.log(`\nQuiz Factory: ${pack.title} (${pack.id})`);
  console.log(`  Regular quiz: ${quiz.regular.questions.length} questions   letters: ${quiz.regular.questions.map(q => q.letter).join(' ')}`);
  console.log(`  SPED quiz:    ${quiz.sped.questions.length} questions   letters: ${quiz.sped.questions.map(q => q.letter).join(' ')}`);
  console.log('');
  console.log(`  ${out.gs}   (paste into script.google.com)`);
  console.log(`  ${out.text}`);
  if (rendered.ok) {
    console.log(`  ${out.cardsPdf}   (${cards.length} cards)`);
    console.log(`  ${cardDir}/card-01.png to card-${String(cards.length).padStart(2, '0')}.png`);
    console.log(`  ${out.answerKeyPdf}   (page 1 regular, page 2 SPED)`);
    if (rendered.overflow.length) {
      console.log(`\n  Heads up: card ${rendered.overflow.join(', ')} has too much text to fit. Shorten its card: line.`);
    }
  } else {
    console.log('\n  I couldn\'t find Chrome, so the study cards and answer key PDFs were not made.');
    console.log(`  You can still open ${out.cardsHtml} and ${out.answerKeyHtml} in Chrome and print them.`);
  }
  const warnings = problems.filter(p => p.level === 'warning');
  if (warnings.length) {
    console.log(`\n  The pack has ${warnings.length} warning${warnings.length === 1 ? '' : 's'}. Run "npm run check -- ${file}" to see them.`);
  }
}

process.exitCode = failed ? 1 : 0;
