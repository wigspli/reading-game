// Fonts are stored in the project's fonts folder and built right into
// each page, so nothing loads from the internet.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const FONT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'fonts');

const cache = new Map();
function dataUrl(file, type) {
  if (!cache.has(file)) {
    const bytes = readFileSync(path.join(FONT_DIR, file));
    cache.set(file, `data:${type};base64,${bytes.toString('base64')}`);
  }
  return cache.get(file);
}

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';

// Atkinson Hyperlegible: made by the Braille Institute for low-vision readers.
// TeX Gyre Adventor: a free font that looks like Century Gothic.
export function fontFaceCss() {
  const atkinson = [400, 700]
    .flatMap(weight => [
      ['latin', LATIN],
      ['latin-ext', LATIN_EXT],
    ].map(([set, range]) => `@font-face {
  font-family: 'Atkinson Hyperlegible'; font-style: normal; font-weight: ${weight}; font-display: block;
  src: url(${dataUrl(`atkinson-hyperlegible-${set}-${weight}-normal.woff2`, 'font/woff2')}) format('woff2');
  unicode-range: ${range};
}`))
    .join('\n');
  const adventor = [
    [400, 'texgyreadventor-regular.otf'],
    [700, 'texgyreadventor-bold.otf'],
  ]
    .map(([weight, file]) => `@font-face {
  font-family: 'TeX Gyre Adventor'; font-style: normal; font-weight: ${weight}; font-display: block;
  src: url(${dataUrl(file, 'font/otf')}) format('opentype');
}`)
    .join('\n');
  return `${atkinson}\n${adventor}`;
}
