# How To Use the Reading Game and Quiz Factory

You write **one pack for each lesson**. From that one file you get:

1. **Two Google Forms quizzes** (regular and SPED), with answer keys
2. **Study cards** that match the quiz, as a PDF and as pictures
3. **A reading game** your class plays on the Smart Board or on Chromebooks

This guide covers everything you need, in this order:

1. [The easiest way: ask Claude](#1-the-easiest-way-ask-claude)
2. [Write a new pack in 10 minutes](#2-write-a-new-pack-in-10-minutes)
3. [Check a pack](#3-check-a-pack)
4. [Make the quiz, study cards, and answer key](#4-make-the-quiz-study-cards-and-answer-key)
5. [Run the quiz script in Google](#5-run-the-quiz-script-in-google)
6. [Put the game online (one time only)](#6-put-the-game-online-one-time-only)
7. [Add a new pack to the game](#7-add-a-new-pack-to-the-game)
8. [Using the game in class](#8-using-the-game-in-class)
9. [Running the commands on your own computer (optional)](#9-running-the-commands-on-your-own-computer-optional)
10. [If something goes wrong](#10-if-something-goes-wrong)
11. [Pack format: every line you can write](#11-pack-format-every-line-you-can-write)

---

## 1. The easiest way: ask Claude

You never have to type a command yourself. Open a Claude Code session with your `reading-game` repository and ask in plain words. For example:

- "Here's my new pack for the Civil War lesson. Check it and fix anything that's wrong."
- "Make the quiz and study cards for `packs/ss8-civil-war.md`."
- "Add my new pack to the game."
- "The checker says line 42 is wrong. What does that mean?"

Claude runs the commands in this guide for you. The rest of the guide explains what happens, in case you want to do it yourself.

---

## 2. Write a new pack in 10 minutes

A pack is a plain text file. You can write it in any text editor, or in a Google Doc and paste it in.

**Steps**

1. Copy the blank template below (it is also in `packs/_template.md`).
2. Fill in the parts you need. Delete the parts you don't.
3. Save it in the `packs` folder. Name it to match the pack's `id`, like `ss8-civil-war.md`.
4. Check it (Section 3).

**The rules, in short**

- A line that starts with `##` starts something new: a passage, or an item.
- Every other line is `key: value`, like `claim: The emperor was harsh.`
- Capital letters and extra spaces don't matter.
- **Passages:** one sentence per line. Numbers like `1.` are optional.
- **Choices:** write the right answer on a `correct:` line and each wrong answer on a `wrong:` line. Write them in any order. The tools shuffle them.
- **SPED:** add `[drop-for-sped]` to the end of the wrong answer you want cut from the SPED quiz. If you don't mark one, the last wrong answer is cut.
- **Notes to yourself:** start the line with `//`. The tools skip it.
- **Quiz or game:** add `quiz: yes` to any item you want on the quiz. Evidence, headline, vocab, and sort items go in the game unless you write `game: no`. Questions go on the quiz only.

**Blank template**

```
# Pack
course: SS6
id: ss6-lesson-name
title: Lesson Title Goes Here

## Passage p1: Passage Title
1. First sentence.
2. Second sentence.
3. Third sentence.

## Evidence e1
passage: p1
claim: Say the idea in new words. Don't copy the sentence.
answer: 2
why: Explain how sentence 2 proves it.

## Evidence e2
passage: p1
claim: Something the passage does NOT say.
answer: none
why: Explain why no sentence proves it.

## Headline h1
passage: p1
correct: The Best Headline
wrong: A Headline About Something Else
wrong: A Headline That Is Too Small
wrong: A Headline From Another Lesson [drop-for-sped]

## Vocab v1
term: word
passage: p1
sentence: 2
correct: what the word means here
wrong: a wrong meaning
wrong: another wrong meaning
wrong: a third wrong meaning [drop-for-sped]

## Sort s1: Sort Title
column: Group A
column: Group B
Group A: A card that belongs in Group A
Group A: Another Group A card
Group B: A card that belongs in Group B
Group B: Another Group B card

## Order s2: Put these in order
step: First thing that happened
step: Second thing that happened
step: Third thing that happened

## Question q1
question: Write the question here?
correct: The right answer
wrong: A wrong answer
wrong: Another wrong answer
wrong: A third wrong answer [drop-for-sped]
card: What the study card teaches. Teach the idea, not the answer letter.
```

**Tips that save time**

- **Claims:** write them in your own words. If a claim copies 6 or more words in a row from its proof sentence, the checker warns you, because students could match words without reading.
- **"No evidence" items:** use them for claims that sound true but aren't in the passage, like "George Washington led the meeting." These build careful readers.
- **Study cards:** every question and headline on the quiz needs a `card:` line. The card teaches the fact the question tests. Vocab items, and evidence items with a sentence number, make their own cards if you skip it. Evidence items with `answer: none` need a `card:` line too.
- **Keep cards short:** under 30 words, because they get read from the back row.
- **SPED passages:** to give the SPED quiz a shorter passage, add a `## SPED Passage p1` section. Then any evidence item from that passage that's on the quiz also needs a `sped-answer:` line with the sentence number from the SPED passage.
- **No long dashes:** the checker warns about them. Use a comma or a period instead.

---

## 3. Check a pack

```bash
npm run check packs/ss8-civil-war.md
```

To check every pack at once:

```bash
npm run check
```

**What you get**

1. **A preview** with every sentence numbered, so you can make sure your `answer:` numbers point to the right sentences.
2. **A list of problems,** each with its line number:
   - **ERROR** means the tools can't use the pack until you fix it. For example: *"Line 42: Evidence item e3 points to sentence 7, but passage p2 only has 5 sentences."*
   - **warning** means it's worth a second look, but the pack still works. For example: *"Possible give-away: the answer to q1 shows up in a choice in q5."*
3. **A last line** that says **READY** or **NOT READY**.

The **give-away check** looks for one quiz item's answer showing up in another quiz item, or in a passage the quiz shows. When it warns you, decide whether it's a real give-away, then change one of the two items or leave it.

---

## 4. Make the quiz, study cards, and answer key

```bash
npm run quiz packs/ss8-civil-war.md
```

It checks the pack first. If there are errors, it stops and shows them.

Your files land in `output/ss8-civil-war/`:

| File | What it is |
|---|---|
| `quiz.gs` | The script that builds both Google Forms quizzes. See Section 5. |
| `study-cards.pdf` | All study cards in one file, for Google Classroom |
| `cards/card-01.png`, ... | One picture per card, to drop into your daily slides |
| `answer-key.pdf` | Page 1 is the regular quiz. Page 2 is the SPED quiz. |
| `quiz-preview.txt` | Both quizzes as plain text, for a quick read-through |

**Good to know**

- **The same pack always makes the same quiz.** Running it again won't reshuffle anything, so your answer key never goes out of date.
- **Answers are spread out.** A, B, C, and D each come up about equally, and the same letter is never correct 3 times in a row.
- **Cards match the quiz in order.** Every quiz item has exactly one card. Cards never show letters or say "the answer to question 3."
- **Version B:** the SPED quiz is titled "Version B" on the form, so students never see the word SPED.

---

## 5. Run the quiz script in Google

You do this once per pack. It takes about 2 minutes.

1. Open `quiz.gs` and copy everything in it.
2. Go to **script.google.com** and sign in with your **school** Google account.
3. Click **New project** (top left).
4. Delete everything in the big code box, then paste.
5. Click the **Save** button (the floppy disk icon), or press Ctrl+S.
6. In the toolbar, the box next to **Debug** should say **createQuizzes**. If it doesn't, click it and pick createQuizzes.
7. Click **Run**.
8. The first time, Google asks for permission:
   - Click **Review permissions**, then pick your school account.
   - If you see **"Google hasn't verified this app,"** click **Advanced**, then **Go to Untitled project (unsafe)**. It's your own script, so it's safe.
   - Click **Allow**.
9. Wait for **"Execution completed"** at the bottom.
10. The **Execution log** shows two links for each quiz:
    - **Edit link:** for you.
    - **Student link:** for students.

Both forms are also saved in your Google Drive.

**Before you assign them**

- Open each form and look it over once.
- Click **Settings**. Under **Quizzes**, choose when students see their grades (right away, or after you review).
- Don't turn on "Shuffle option order." The choices are in a set order so they match your answer key and study cards.

**Assigning in Google Classroom**

1. Go to **Classwork**, click **Create**, then **Assignment**.
2. Click the **Google Drive** button and pick the regular quiz. Assign it to the class.
3. Make a second assignment with the **Version B** quiz. In the **For** box, pick only the students who get the SPED version.

**Running it again** makes two **new** forms. It never changes the old ones. If you fix a pack after students have taken a quiz, make new forms and delete the old ones from Drive.

---

## 6. Put the game online (one time only)

The game lives on GitHub Pages, so you share one link that never changes. Free GitHub Pages needs the repository to be public. Your packs and the game's code will be visible to anyone who finds them. They contain no student information.

1. **Make the repository public.**
   - Open your `reading-game` repository on github.com and click **Settings**.
   - Scroll to **Danger Zone** at the bottom and click **Change visibility**.
   - Choose **Public** and confirm.
2. **Turn on Pages.** In the left sidebar under Settings, click **Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. **Publish.**
   - Click the **Actions** tab, then **Publish the game** on the left.
   - Click **Run workflow**, then the green **Run workflow** button.
   - Wait about 2 minutes for a green check mark.
4. **Open your game:** **https://wigspli.github.io/reading-game/**

**Test it on a student Chromebook** while signed in as a student. If GoGuardian blocks it, ask your tech coordinator to allow `wigspli.github.io`.

From then on, the game rebuilds on its own every time a pack changes.

---

## 7. Add a new pack to the game

You don't need any commands for this. On github.com:

1. Open your `reading-game` repository and click the **packs** folder.
2. Click **Add file**, then **Upload files**.
3. Drag in your pack file, like `ss8-civil-war.md`.
4. Click **Commit changes**.
5. Click the **Actions** tab. Wait for a **green check mark** next to the newest run. It takes about 2 minutes.
6. Refresh the game page. Your pack shows up under its class.

**To fix a pack that's already online,** open it in the `packs` folder on github.com, click the **pencil icon**, make your change, and click **Commit changes**.

**If you see a red X instead of a green check:**
- The pack has an error, so the game was **not** updated. The old game stays online, so students never see a broken item.
- Click the red X, then the step that failed, to see the line number and the problem.
- Fix the pack and upload it again.

(Warnings never block publishing. Only errors do.)

---

## 8. Using the game in class

**Starting a game:** pick the class, then the lesson, then **Smart Board** or **Chromebook**. Then choose:

- **Rounds:** a mix, or just Evidence Hunt, Headline Desk, or Sort It
- **How many items:** 5, 10, or all
- **Teacher settings** (all off unless you turn them on):
  - Read-aloud button (reads the passage only, never the answers)
  - Larger text
  - A timer for each item (Smart Board only)

**The three rounds**

- **Evidence Hunt:** read the passage and the claim. Tap the sentence that proves the claim, or tap **No evidence**.
- **Headline Desk:** read the story and pick the best headline. Vocab items show up as **bonus words**, right after the headline for the same passage.
- **Sort It:** put cards into groups, or put them in order. Students can tap a card and then tap where it goes, or drag it.

**Smart Board mode**

- **Teams:** Team Sun and Team Moon take turns. A bonus word stays with the team that just answered the headline.
- **Teacher buttons** are in the gray strip on the right:
  - **Next:** go on after students answer.
  - **Reveal:** show the answer, with no point.
  - **Undo point:** take back the last point given.
  - **Skip:** move to a new item.
  - **End game:** tap it twice, so it can't happen by accident.
- **Full screen:** in Chrome, tap the **⋮** menu, then the **full screen** square next to Zoom.

**Chromebook mode**

- Post the game link in Google Classroom.
- Students play at their own pace. No names are asked for, and nothing is saved.
- The end screen shows a big **"Show your teacher"** card with the lesson, the score, and the date. You can check it as you walk the room.
- **"Try the ones I missed"** replays only the missed items. The card then shows both the first try and the retry.

---

## 9. Running the commands on your own computer (optional)

You only need this if you want to run the commands yourself instead of asking Claude. It works on a Mac or Windows computer, but not on a Chromebook.

1. Install **Node.js**: go to nodejs.org and download the **LTS** version. Install it like any program.
2. Get the project: on your repository's page on github.com, click the green **Code** button, then **Download ZIP**. Unzip it.
3. Open a terminal in the project folder:
   - **Mac:** open the **Terminal** app, type `cd` and a space, drag the project folder into the Terminal window, and press Return.
   - **Windows:** open the folder, click the address bar, type `cmd`, and press Enter.
4. Run this once:

```bash
npm install
```

5. Now the commands in Sections 3 and 4 work.

**Study card PDFs on your own computer:** if the quiz command says it couldn't find Chrome, open `study-cards.html` and `answer-key.html` in Chrome. Press Ctrl+P (Cmd+P on a Mac) and choose **Save as PDF**.

**If you change files on your computer,** upload the changed pack to github.com (Section 7) so the game gets it.

---

## 10. If something goes wrong

| What you see | What to do |
|---|---|
| The checker says **NOT READY** | Fix each **ERROR** line it lists, then check again. Warnings can wait. |
| "I don't know `wrng:`. Did you mean `wrong:`?" | A typo in a key. Fix the spelling. |
| "points to sentence 7, but passage p2 only has 5 sentences" | Look at the preview. The sentence numbers are next to each sentence. |
| "needs a sped-answer: line" | The passage has a SPED version and the item is on the quiz. Add `sped-answer:` with the sentence number from the SPED passage. |
| Google says **"This app is blocked"** | Your school controls Apps Script. Ask your tech coordinator to allow it. |
| A red X in the **Actions** tab | The pack has an error. The old game stays online. Click the red X to see which line. |
| A new pack doesn't show in the game | Wait for the green check in **Actions**, then refresh the page. If the check is red, see the row above. |
| GoGuardian blocks the game | Ask your tech coordinator to allow `wigspli.github.io`. |
| Board text looks small on a different screen | The board view always fits the screen. Turn on **Larger text** in Teacher settings. |

---

## 11. Pack format: every line you can write

**Pack info** (at the top, under `# Pack`)

| Line | What it means |
|---|---|
| `course:` | SS6, SS7, or SS8 |
| `id:` | Short name with lowercase letters, numbers, and hyphens, like `ss8-civil-war`. Name the file the same thing. |
| `title:` | The lesson title students see |

**Sections** (each starts with `##`)

| Heading | What it is |
|---|---|
| `## Passage p1: Title` | A reading. One sentence per line, 3 to 8 sentences. |
| `## SPED Passage p1` | A shorter version of passage p1 for the SPED quiz (optional) |
| `## Evidence e1` | Which sentence proves the claim? |
| `## Headline h1` | Pick the best headline for a passage |
| `## Vocab v1` | What does this word mean in this sentence? |
| `## Sort s1: Title` | Sort cards into 2 or 3 groups |
| `## Order s2: Title` | Put cards in order |
| `## Question q1` | A regular multiple choice quiz question |

Item names like `e1` and `q3` are optional. If you leave them off, the tools number the items for you.

**Lines inside items**

| Line | Used in | What it means |
|---|---|---|
| `passage:` | evidence, headline, vocab | Which passage, like `p1` |
| `claim:` | evidence | The claim to prove |
| `answer:` | evidence | Sentence number, or `none` |
| `sped-answer:` | evidence | Sentence number in the SPED passage |
| `sped-claim:` | evidence | A simpler claim for the SPED quiz |
| `question:` | question (also headline, vocab) | The question. Headline and vocab have a built-in question if you skip it. |
| `correct:` | headline, vocab, question | The right answer |
| `wrong:` | headline, vocab, question | A wrong answer. Write 2 or 3. Add `[drop-for-sped]` to one. |
| `sped-question:`, `sped-correct:`, `sped-wrong:` | headline, vocab, question | Replacement text for the SPED quiz |
| `term:` | vocab | The word |
| `sentence:` | vocab | The sentence it's in. Write it out, or just a number like `2` along with `passage:`. |
| `column:` | sort | A group name. Write 2 or 3. |
| `Group name: card text` | sort | A card, and the group it belongs in |
| `step:` | order | A card. Write them in the correct order. |
| `title:` | sort, order | What students are sorting (you can also put it in the heading) |
| `why:` | any | Shown after students answer. Every miss teaches. |
| `card:` | any quiz item | What the study card teaches |
| `quiz:` | any | `yes` puts it on the quiz |
| `game:` | any | `no` keeps it out of the game |
