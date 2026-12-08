// A plain text copy of both quizzes, for a quick read-through.

export function quizText(quiz) {
  const out = [];
  for (const v of [quiz.regular, quiz.sped]) {
    out.push('='.repeat(64));
    out.push(`${v.label.toUpperCase()} QUIZ: ${v.formTitle}`);
    out.push('='.repeat(64));
    for (const q of v.questions) {
      out.push('');
      out.push(`${q.number}. ${q.title}   [${q.itemId}, card ${q.cardNumber}]`);
      if (q.help) {
        for (const line of q.help.split('\n')) out.push(`      ${line}`);
      }
      q.choices.forEach((c, i) => {
        out.push(`   ${i === q.correct ? '*' : ' '} ${String.fromCharCode(65 + i)}. ${c}`);
      });
    }
    out.push('');
    const counts = {};
    for (const q of v.questions) counts[q.letter] = (counts[q.letter] || 0) + 1;
    out.push(`Correct letters in order: ${v.questions.map(q => q.letter).join(' ')}`);
    out.push(`Letter count: ${Object.keys(counts).sort().map(k => `${k}=${counts[k]}`).join('  ')}`);
    out.push('');
  }
  out.push('* marks the correct answer.');
  return out.join('\n');
}
