# Reading Game and Quiz Factory

One content pack per lesson becomes:

- **Two Google Forms quizzes** (regular and SPED) with answer keys
- **Study cards** that match the quiz, as a PDF and as pictures
- **A reading game** (Evidence Hunt, Headline Desk, and Sort It) for the Smart Board or Chromebooks

**Start here: [HOW-TO.md](HOW-TO.md)**

The game: https://wigspli.github.io/reading-game/

## Commands

```bash
npm run check packs/ss6-qin-han.md
```

```bash
npm run quiz packs/ss6-qin-han.md
```

```bash
npm test
```

```bash
npm run test:game
```

## Folders

- `packs/`: one file per lesson (`_template.md` is the blank template)
- `src/pack/`: reads and checks packs
- `src/quiz/`: builds the Google Forms script, study cards, and answer keys
- `src/game/`: the reading game
- `fonts/`: bundled fonts (Atkinson Hyperlegible, TeX Gyre Adventor) and their licenses
- `test/`, `test-game/`: tests
