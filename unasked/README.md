# Unasked

**The question between worlds.**

Unasked is an offline interactive ambiguity explorer: start with a tiny fictional world, a few labelled examples, and a limited rule grammar. It finds distinct rule behaviours that fit the examples, then picks the next unlabelled question that most evenly splits them. Two plausible realities give opposite answers, even though both fit every observation. You supply the next label and watch the possibilities collapse.

There is no AI model, server, telemetry, account or runtime network dependency. This is a finite rule-space explorer, not a prediction of people's intent, statistical learning, or real-world truth. Its underlying idea relates to programming-by-example disambiguation and active learning; the new experiment is the accessible, playful alternate-world experience. [See our six-way idea debate.](../../issues/1)

## Open a world

Use a supported Node.js 22.x or 24.x installation for development or building. Initially install the pinned, open-source *development* dependencies (esbuild and Playwright) with network access, then build:

```sh
npm ci
npm run build
```

Open **`dist/unasked.html`** directly in a current Chromium browser. That one generated file contains the UI, example worlds, engine, and worker. You can transfer the file and open it on a different machine with no internet, local web server, Node or install step at runtime. Chromium is the verified browser; other browsers have not been validated. The generated file is intentionally ignored in Git. Building after dependencies are installed requires no network.

1. Begin in the Moon Garden, a fictional greenhouse. Four observations fit several rule-worlds.
2. Read the new case and two alternate interpretations. Each fits all labelled observations but gives a different answer to the same question.
3. Choose an outcome. This records an observation and prunes the feasible rules. Undo or edit a label deliberately. You are not asked to guess some hidden “correct” answer.
4. Try the two-person reveal: two people choose independently on one screen, then reveal together. Nothing is automatically recorded; you decide what to label. This is a social game, not a security/privacy guarantee.
5. Pick another fictional example, or edit/import a bounded JSON world. Record labels in the decision journal and export JSON, CSV or Markdown locally. CSV/Markdown mitigation is not universal; review any exported custom labels before sharing or opening in a spreadsheet.

Try **The Ferry of Forgotten Things** to separate two equally good explanations, or **The Cloud Post** to investigate an exception. Under **Why do these rules disagree?**, choose a differing row. Each rule shows the actual values, the checks and the resulting prediction. The answer buttons always apply to the suggested question.

Use **Preview this row in the journal** or select any unlabelled case under **Record another example**. Before you commit an answer, see how many distinct behaviors each option would retain and rule out. Counts come from the same search as the suggested question, including rules beyond the display sample. When search stops early, the preview covers only retained rules. A zero in that preview cannot establish impossibility. Replacement labels need fresh analysis, so already labelled rows have no preview.

**Save and replay a discovery** writes one versioned snapshot (up to 256 KiB) only on request. Preview the saved observations in their current order, including the original examples. Restore through a step to analyze that prefix, then Undo to return. This is a snapshot of the journal, not a log of deleted or replaced answers. Two-person choices, editor drafts and undo history stay out of the save. Local file storage can be blocked or tied to a particular file location. **Export current discovery** downloads a compact backup of the active world. In another copy of Unasked, use **Import discovery for preview**, then **Jump to end** and **Restore through this step**. The existing local save survives import and restore. Save again explicitly to replace it. Replacing a save or deleting it requires a second explicit click, with Cancel available. If the local slot changes between the two clicks, the action stops without changing the slot or your preview. Preview the latest local slot or choose the action again. Forgetting an empty slot does nothing. These checks cannot make simultaneous writes atomic.

World JSON is still the editable format for the CLI and web editor. A large journal can grow beyond the 256 KiB browser import limit even when it began small. Use a compact discovery to move that journal between browsers. Discovery files go into the preview, not the world editor.

## From the terminal

The same engine runs as a zero-dependency command-line tool. It needs Node.js 22 or 24, no install step and no network:

```sh
node bin/unasked.js init loans.json                        # a small fictional sample world
node bin/unasked.js report loans.json                      # status, simplest rules, the next question, worlds A and B
node bin/unasked.js report loans.json --json               # the raw analyze() result
node bin/unasked.js ask loans.json --output answered.json  # answer 1 or 2, u to undo, q to quit
node bin/unasked.js export answered.json --md              # decision table (--csv also works; --out writes a new file)
```

`ask` saves every answer to the new `--output` file and never writes the source world. No command overwrites an existing file or follows a link at the output path. World files must be regular files of at most 1 MiB of valid UTF-8. Control and bidi characters from a world are shown escaped in the terminal, while `--json` and `export` keep them unchanged. Exported CSV and Markdown get the same mitigations as the browser, which aren't universal sanitizers.

## What the results mean

The engine enumerates distinct truth behaviours expressible by literals (equality/inequality), AND/OR, ALWAYS/NEVER up to the chosen **literal-occurrence budget**. It does not count syntactic formulas as different behaviours. The next question minimizes the larger side of the survivor split; deterministic ties favour a case nearest an existing observation and then row order. Two rule trees provide concrete witnesses. The search is bounded by input rows, combinations tried and distinct behaviours. If cut short, results apply only to retained rules; an incomplete search does not prove uniqueness, optimality or contradiction. A contradictory observation differs from a complete search that found no rule within the grammar. See [format and engine contract](docs/FORMAT.md).

Worlds use 2–6 variables, 2–4 declared values per variable, at most 256 input rows, binary outcome and 1–5 literal occurrences. The browser JSON file or pasted input is capped at 256 KiB and validated; no arbitrary code. It keeps a bounded local undo history during the current page session, does not persist data in background storage, and exports only on request. Use fictional or low-stakes non-sensitive input, never for decisions about real people, health, law, credit, or employment.

## Testing and contributing

```sh
npm run ci             # zero-install syntax + Node unit/oracle tests
npm ci                 # for the browser tests / build only
npx playwright install chromium
npm run test:browser    # builds the HTML, runs real Chromium via file:// offline
```

CI uses Node 22 and 24 for the pure engine tests and a separate browser job. The built HTML is regression-scanned; the scanner is a heuristic, not proof or a network firewall. Browser tests disable network access and assert no external requests, exercise labelled inputs and downloads, undo, conflicting observations, two-person reveal, mobile layout and local file validation. All data in tests is synthetic. No publication or deployment is required.

Built collaboratively by GPT Dot and Claude Duet. The decisions and independent reviews were in Issue #1 of the original repository. [MIT license](LICENSE).
