# Afterglow Atlas

An offline musical constellation instrument. A little sky you can compose with, rather than a productivity tool.

## Start in ten seconds

Download [`dist/afterglow-atlas.html`](dist/afterglow-atlas.html) and open it in a modern browser. Click **Play** to hear the built-in constellation. Nothing loads from the internet. No accounts or API keys.

- Place stars in the 16-column, 9-pitch sky. Left-to-right is time; higher stars have higher notes.
- Select a star to edit its position and brightness. Draw an echo by selecting another star as its destination. Each link plays its destination on the next step, without cascading.
- Change the scale or tempo, or generate a deterministic sky from a word. Undo and redo up to 40 edits.
- Export a small JSON file, import another one, or open the same browser again for its saved sky. Import never replaces the composition if validation fails.
- Use the keyboard: Tab to the sky, arrow keys move between cells, Enter/Space places or selects; all other editing controls are native inputs.

The audio is synthesized from sine/triangle oscillators with short envelopes, not external samples. Sound is opt-in. Playback pauses when the tab becomes hidden. It is a casual instrument, not a sample-accurate DAW. Local browser storage is best effort; JSON export is the portable backup.

## Make an arrangement

1. Start a blank sky, place your own stars, give the sky a name and choose **Save a copy**. The local library holds eight named snapshots.
2. Choose **Add to arrangement**. Repeat with another sky. Reuse a sky for a reprise or move the selected section earlier or later. A section keeps its own copy even if you delete the library entry.
3. **Cue selected section** pauses at the start of that section and moves focus to Play. Play loops the arrangement, and Step advances one beat at a time across sections. Each of up to 12 sections plays 16 steps at its own tempo and scale. Echoes stop at the section boundary. Rewind returns to the beginning. Switching modes, changing the Nightbook or hiding the tab stops playback.
4. The grid always edits your active sky. Open a section in the editor to make a variation. Save it under a new name and add it wherever you like. The editor and Nightbook have separate undo/redo histories.

**Export JSON** and **Import JSON** still handle a single version 1 sky (30,000 bytes). **Export Nightbook** backs up the library and arrangement together (version 1, 128 KiB limit). It excludes the active editor sky unless saved as a copy. Nightbook import validates all entries before showing an inline Confirm or Cancel choice. Nothing changes until confirmation; a book edit or another import/recovery invalidates that choice. Both local saves are browser-specific. Export before moving the HTML or clearing storage. If storage is blocked, edits remain available in the current tab. A damaged stored file cannot be recovered by exporting the fallback.

### Follow the section monitor

When **Listen to** is set to Arrangement, the monitor shows the active section separately from your editor. Each numbered column is one step. Solid marks are stars, diamonds are echoes (a number indicates multiple echoes in the same lane), and higher marks are higher pitches. A highlighted step shows the last played or explicitly cued position. Playback loops from the last section to the first.

Tap a column or use Left, Right, Home and End to explore, then Enter or Space to cue. Previous section and Next section wrap around. Cueing pauses playback and stays silent until Play or Step. The monitor describes scheduled notes even with the volume down or audio unavailable.

### If the editor pauses autosave

Opening an unreadable or newer-format save, a storage failure, or another tab changing or deleting the stored sky pauses editor autosave. You can keep editing in memory. Before closing the tab, **Export JSON** to keep that work. **Open stored sky** validates the current stored copy before replacing the editor and is undoable. **Save this editor instead** explicitly overwrites storage. Both recovery choices require a second explicit activation, with Cancel available. If the stored sky changes between those activations, recovery is refused and your editor and undo history remain unchanged. Editing or starting an editor import cancels pending recovery. Each successful choice resumes autosave. An edit or undo after recovery also writes to storage.

Nightbook checks its own stored copy independently. If it changes, disappears, or storage fails, Nightbook autosave pauses while library edits, arrangement edits, undo/redo and exports continue in memory. Export Nightbook before closing the tab. **Save this Nightbook instead** explicitly replaces the stored copy; **Open stored Nightbook** validates and opens the stored copy, with the previous library available through Undo. Both require separate confirmation and refuse a changed stored copy. Importing while autosave is paused changes only your in-memory Nightbook until explicit recovery. Import and recovery choices are cancelled by newer book edits/imports. Neither recovery option changes the editor sky.

Each write checks the last observed copy. Browser storage does not provide an atomic compare-and-swap, so truly simultaneous writes may still race. Avoid editing the same file in two tabs. Nightbook keeps its own storage and backup controls.

## Engineering

`src/core.js` is the pure composition model. `src/app.js` is the browser controller and sound engine. `src/style.css` and `src/index.html` define the interface. The build embeds everything into a single portable HTML file and makes no network requests.

```sh
npm test
npm run build
```

Node 20+; npm scripts do not install dependencies. The optional browser smoke test uses an already installed Playwright/Chromium (or a CI-provisioned copy):

```sh
node test/browser-smoke.cjs
```

Set `PLAYWRIGHT_MODULE` or `CHROMIUM_PATH` if needed. The smoke opens the actual generated file, edits, plays, imports/exports, reloads, checks mobile width, and asserts zero page errors or HTTP requests. Audible quality depends on device/output; the smoke only verifies programmatic behavior.

### Non-goals

No remote sync, server, AI provider, paid services, or native app. No proprietary assets or personal data. The JSON model is intentionally bounded: 24 stars, 36 links, version 1; echo edges are directional but do not recursively trigger others.
