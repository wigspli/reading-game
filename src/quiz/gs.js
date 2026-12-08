// Writes the Google Apps Script (.gs) file that builds both Google Forms.

import { SPED_VERSION_NAME } from './build.js';

function jsLiteral(value) {
  // Two rare invisible characters would break the script, so write them as codes.
  return JSON.stringify(value, null, 2)
    .split(String.fromCharCode(0x2028)).join('\\u2028')
    .split(String.fromCharCode(0x2029)).join('\\u2029');
}

export function generateGs(quiz, cards) {
  const feedbackFor = cardNumber => {
    const card = cards.find(c => c.number === cardNumber);
    return card && card.plain ? card.plain : null;
  };
  const version = v => ({
    label: v.label,
    formTitle: v.formTitle,
    description: v.description,
    questions: v.questions.map(q => ({
      title: q.title,
      help: q.help,
      choices: q.choices,
      correct: q.correct,
      points: q.points,
      feedback: feedbackFor(q.cardNumber),
    })),
  });
  const data = {
    packId: quiz.packId,
    title: quiz.title,
    versions: [version(quiz.regular), version(quiz.sped)],
  };

  return `/**
 * QUIZ FACTORY
 * Pack: ${quiz.title} (${quiz.packId})
 *
 * This script makes TWO Google Forms quizzes, with answer keys and points:
 *   1. Regular quiz:  "${quiz.regular.formTitle}"
 *   2. SPED quiz:     "${quiz.sped.formTitle}"
 *      (Students see "${SPED_VERSION_NAME}", never the word SPED.)
 *
 * HOW TO RUN IT (about 2 minutes)
 *   1. Go to script.google.com and sign in with your school Google account.
 *   2. Click "New project" (top left).
 *   3. Delete everything in the big code box.
 *   4. Paste in this whole file.
 *   5. Click the Save button (the floppy disk icon), or press Ctrl+S.
 *   6. Look at the top toolbar. The box next to "Debug" should say
 *      createQuizzes. If it doesn't, click it and pick createQuizzes.
 *   7. Click "Run".
 *   8. The first time, Google asks for permission:
 *        a. Click "Review permissions".
 *        b. Pick your school account.
 *        c. If you see "Google hasn't verified this app," click "Advanced,"
 *           then click "Go to Untitled project (unsafe)." This is your own
 *           script, so it is safe.
 *        d. Click "Allow." (It asks to manage your Google Forms. That is how
 *           it makes the quizzes.)
 *      If you see "This app is blocked," your school controls this setting.
 *      Ask your tech coordinator to allow Google Apps Script.
 *   9. Wait for "Execution completed" at the bottom. It takes 10 to 30 seconds.
 *  10. The Execution log at the bottom shows two links for each quiz:
 *        Edit link: for you.
 *        Student link: put this one in Google Classroom.
 *      Both quizzes are also saved in your Google Drive.
 *
 * GOOD TO KNOW
 *   - Running it again makes two NEW forms. It never changes old ones.
 *   - Answer choices stay in a set order on purpose, so the forms match
 *     your printed answer key and the study cards. Please don't turn on
 *     "Shuffle option order" in the form.
 *   - Each question is worth 1 point. When a student misses one, they see
 *     the study card text as feedback (once you release grades).
 */

function createQuizzes() {
  var made = QUIZ.versions.map(buildQuizForm_);
  Logger.log('All done! Two quizzes were made for: ' + QUIZ.title);
  made.forEach(function (form) {
    Logger.log('');
    Logger.log(form.label + ' quiz: ' + form.formTitle);
    Logger.log('  Edit link (for you): ' + form.editUrl);
    Logger.log('  Student link (for Classroom): ' + form.studentUrl);
  });
}

function buildQuizForm_(version) {
  var form = FormApp.create(version.formTitle);
  form.setIsQuiz(true);
  form.setDescription(version.description);
  form.setShuffleQuestions(false);

  form.addTextItem().setTitle('Your name').setRequired(true);

  version.questions.forEach(function (q) {
    var item = form.addMultipleChoiceItem();
    item.setTitle(q.title);
    if (q.help) item.setHelpText(q.help);
    item.setChoices(q.choices.map(function (text, i) {
      return item.createChoice(text, i === q.correct);
    }));
    item.setPoints(q.points);
    item.setRequired(true);
    if (q.feedback) {
      item.setFeedbackForIncorrect(FormApp.createFeedback().setText(q.feedback).build());
    }
  });

  return {
    label: version.label,
    formTitle: version.formTitle,
    editUrl: form.getEditUrl(),
    studentUrl: form.getPublishedUrl(),
  };
}

// The quiz questions. Made by the Quiz Factory from ${quiz.packId}.md.
// To change a question, edit the pack and run "npm run quiz" again.
var QUIZ = ${jsLiteral(data)};
`;
}
