// Every pack in the packs folder is baked into the game when it is built.
// Packs with errors are left out, so students never see a broken item.

import { checkPack } from '../pack/index.js';

const files = import.meta.glob('../../packs/*.md', { query: '?raw', import: 'default', eager: true });

export const packs = Object.entries(files)
  .map(([path, text]) => ({ name: path.split('/').pop(), text }))
  .filter(f => !f.name.startsWith('_'))
  .map(f => {
    const result = checkPack(f.text, { fileName: f.name });
    if (!result.ok) {
      console.warn(`Left out ${f.name}: it has ${result.errors.length} error(s). Run "npm run check".`);
      return null;
    }
    return result.pack;
  })
  .filter(Boolean)
  .sort((a, b) => a.course.localeCompare(b.course) || a.title.localeCompare(b.title));

export function packById(id) {
  return packs.find(p => p.id === id) || null;
}
