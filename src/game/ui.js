// Small helpers for building the screen.

import { smartQuotes } from '../pack/text.js';

// For text students read: curly quotes, safe for the page.
export function esc(text) {
  return smartQuotes(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// For hidden values inside the page (not shown to students). Exact text, kept safe.
export function attr(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Today's date in plain words, like "Tuesday, December 8, 2026".
export function todayText(date = new Date()) {
  return date.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}
