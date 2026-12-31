# Play Whisper Lane

Download or clone the repository and keep its folders together. Open `index.html` directly from your disk in a modern browser. The game uses no account, install, server, audio, or network connection.

1. Pick a street. **The Bakery Door** starts with a two-villager puzzle.
2. Read the first whisper and each crier's wanted headline. Select a villager (mouse, touch, or Tab and Enter/Space), then select an empty bench to seat them. Select a seated villager to move them or swap with another villager; the **Return selected villager to square** button clears their seat. An empty bench passes the words on unchanged.
3. **Send whisper** prints all the comic frames and the actual headlines. **Step** starts with one frame, and the comic's previous/next controls let you inspect its changes at your own pace. A wrong headline is still a comic; edit the seating and try again.
4. **Undo seating** restores the previous seating. **Clear benches** starts a blank plan. On the fifth street, the shared bench changes what both lanes hear; each branch then gets its own headline.

The final two streets have two shared benches. **Get a clue** asks a question about the rules. **Show one seat** checks your current placements and suggests a required seat or one possible move. If no completion fits, it asks you to reconsider a placement. Editing or switching streets hides the hint.

Keyboard navigation stays in the comic controls at either frame boundary. When Undo or Clear benches becomes unavailable, focus returns to the first bench; returning a selected villager puts focus back on their card. Cancelling a draft confirmation returns focus to the original draft action.

All seven streets can be tried in any order. When available, browser storage remembers cleared badges and the last street under `whisper-lane.progress.v1`. Benches, hint state and undo history start fresh when opening a street. To keep a seating, use **Save seating draft**. Each street has a separate local slot (`whisper-lane.draft.v1.<street-id>`). **Resume saved draft** loads only the saved benches, clears the comic and hint, and makes the previous seating available through Undo. It does not grant a cleared badge. **Replace saved draft** and **Forget saved draft** require a second explicit confirmation; Cancel or any seating edit dismisses it. A changed draft from another tab requires a new decision, not an automatic overwrite. Storage cannot make simultaneous writes atomic. Clearing or undoing benches, switching streets, or winning does not change a saved draft; no autosave or automatic resume occurs. Storage for local files varies by browser and file location. When blocked, badges and current benches last for this session and draft operations leave them unchanged. Nothing is sent.

For development, use Node.js 22 or 24 and run `node --test`. See the [engine contract](ENGINE.md) for the deterministic rules and level format.
