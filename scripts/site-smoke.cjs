// Opens the built site the two ways people will: from disk, and from a web server under /offline-toybox/ like GitHub Pages.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const site = path.join(__dirname, '..', 'site');
const base = '/offline-toybox/';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const toys = [
  ['Afterglow Atlas', '#play'],
  ['Unasked', '#question-heading'],
  ['Whisper Lane', '#street-title'],
  ['Heddle', '#source'],
];

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  let file = pathname.startsWith(base) ? path.join(site, decodeURIComponent(pathname.slice(base.length))) : null;
  if (file && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file || !file.startsWith(site) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
});

async function visit(browser, home, allowed) {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 800, height: 1000 }, { width: 360, height: 740 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push('page error: ' + e.message));
    page.on('console', (m) => m.type() === 'error' && problems.push('console: ' + m.text()));
    page.on('response', (r) => r.status() >= 400 && problems.push(r.status() + ' ' + r.url()));
    page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(allowed)) problems.push('outside request: ' + r.url()); });
    for (const [name, landmark] of toys) {
      await page.goto(home);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflow <= 0, 'front page is wider than a ' + viewport.width + 'px screen');
      await page.getByRole('link', { name }).click();
      await page.locator(landmark).waitFor({ state: 'visible' });
      assert.match(await page.title(), new RegExp(name));
    }
    assert.deepEqual(problems, []);
    await context.close();
  }
}

(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    await visit(browser, pathToFileURL(path.join(site, 'index.html')).href, pathToFileURL(site).href);
    await visit(browser, origin + base, origin + base);
    console.log('Front page and all four toys open from disk and from a web server, on desktop, tablet and phone sizes.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
