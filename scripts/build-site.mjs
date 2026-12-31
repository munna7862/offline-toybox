// Builds the website into site/: the front page plus the four toys.
// Unasked needs its dev dependencies first: npm ci --prefix unasked
import { cp, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
process.chdir(root);
execFileSync(process.execPath, ['afterglow-atlas/scripts/build.cjs'], { stdio: 'inherit' });
execFileSync(process.execPath, ['unasked/scripts/build-offline.mjs'], { stdio: 'inherit' });

await rm('site', { recursive: true, force: true });
for (const toy of ['afterglow-atlas', 'unasked', 'whisper-lane', 'heddle']) await mkdir(`site/${toy}`, { recursive: true });
await cp('home/index.html', 'site/index.html');
await cp('LICENSE', 'site/LICENSE');
await cp('afterglow-atlas/dist/afterglow-atlas.html', 'site/afterglow-atlas/index.html');
await cp('unasked/dist/unasked.html', 'site/unasked/index.html');
// Heddle keeps its built page in the repo. Its own build:check, which CI runs, makes sure that it's up to date.
await cp('heddle/playground/heddle.html', 'site/heddle/index.html');
for (const part of ['index.html', 'styles.css', 'src', 'levels']) await cp(`whisper-lane/${part}`, `site/whisper-lane/${part}`, { recursive: true });
console.log('Built site/. Open site/index.html in a browser.');
