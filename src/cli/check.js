#!/usr/bin/env node
// npm run check -- packs/ss6-qin-han.md
// npm run check              (checks every pack in the packs folder)
// npm run check -- --quiet   (skip the preview, show only problems)

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { checkPack } from '../pack/index.js';
import { formatPreview, formatProblems } from '../pack/preview.js';

const args = process.argv.slice(2);
const quiet = args.includes('--quiet');
let files = args.filter(a => !a.startsWith('--'));

if (!files.length) {
  if (!existsSync('packs')) {
    console.log('I can\'t find a packs folder. Run this from the reading-game folder.');
    process.exit(1);
  }
  files = readdirSync('packs')
    .filter(f => f.endsWith('.md') && !f.startsWith('_'))
    .sort()
    .map(f => path.join('packs', f));
}

let anyErrors = false;
for (const file of files) {
  if (!existsSync(file)) {
    console.log(`\nI can't find "${file}". Check the spelling, and that the file is in the packs folder.`);
    anyErrors = true;
    continue;
  }
  const { pack, problems, errors, warnings } = checkPack(readFileSync(file, 'utf8'), { fileName: file });
  console.log('');
  if (!quiet) {
    console.log(formatPreview(pack));
    console.log('');
  }
  console.log(`Problems in ${file}:`);
  console.log(formatProblems(problems));
  console.log('');
  if (errors.length) {
    anyErrors = true;
    console.log(`NOT READY: ${file} has ${errors.length} error${errors.length === 1 ? '' : 's'} and ${warnings.length} warning${warnings.length === 1 ? '' : 's'}. Fix the errors, then run the check again.`);
  } else {
    console.log(`READY: ${file} has no errors${warnings.length ? ` (${warnings.length} warning${warnings.length === 1 ? '' : 's'} worth a look)` : ''}.`);
  }
}

process.exitCode = anyErrors ? 1 : 0;
