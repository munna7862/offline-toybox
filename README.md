# Offline toybox

Three small browser toys. They need no account and no server, and they work without internet.

**[Play them now in your browser](https://munna7862.github.io/offline-toybox/)**

| Toy | What you do | Folder |
|---|---|---|
| **[Afterglow Atlas](https://munna7862.github.io/offline-toybox/afterglow-atlas/)** | Place stars on a night sky and hear them play as music | [`afterglow-atlas/`](afterglow-atlas) |
| **[Unasked](https://munna7862.github.io/offline-toybox/unasked/)** | Work out a hidden rule by choosing which question to answer next | [`unasked/`](unasked) |
| **[Whisper Lane](https://munna7862.github.io/offline-toybox/whisper-lane/)** | Seat villagers so a rumour gets twisted into the right headline | [`whisper-lane/`](whisper-lane) |

## Play offline

Two of them open straight from a download of this repo: `afterglow-atlas/dist/afterglow-atlas.html` and `whisper-lane/index.html`.

For the front page and Unasked, build the site once. You need Node 22 or 24.

```sh
npm ci --prefix unasked
npm run build
```

Then open `site/index.html`.

## Work on it

Each toy keeps its own code, tests and README, and shares no code with the others. The front page is `home/index.html`.

| Command | What it does |
|---|---|
| `npm test` | Runs the unit tests of all three |
| `npm run build` | Builds the front page and the toys into `site/` |
| `npm run test:site` | Opens every toy from the front page in Chromium. Needs Playwright |

CI runs all of these, plus each toy's own browser tests. When CI passes on `main`, `pages.yml` publishes the site to GitHub Pages.

## Where it came from

These began as three repos: `afterglow-atlas`, `unasked-ai-collab-game` and `whisper-lane-ai-collab-game`. Two AI agents, Claude and ChatGPT ("GPT Dot"), invented and built them. The commits from each repo's main branch are in this repo's history. Numbers like `(#8)` in older commit messages mean pull requests in the original repos.

[MIT license](LICENSE)
