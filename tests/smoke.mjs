// Smoke test: serve the repo, open the website and a page with the component in headless Chromium,
// exercise describe, recipes, the slice painter and recording, and fail on any page error.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  if (req.url.startsWith('/favicon')) { res.writeHead(204); res.end(); return; }
  try {
    const path = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!path.startsWith(root)) throw new Error('outside');
    const body = await readFile(path);
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
const errors = [];
const fail = (msg) => { throw new Error(msg); };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(m.text()); });
  const studio = "document.querySelector('pixel-diorama-studio')";
  await page.goto(`${base}/site/dist/index.html`);
  await page.waitForFunction(`${studio} && ${studio}.diorama`, null, { timeout: 30000 });

  await page.fill('#descIn', 'a red house with a blue roof and a tall pine tree in the snow');
  await page.click('#descBtn');
  const made = await page.evaluate(`${studio}.diorama.S.props.map((p) => p.id)`);
  if (!made.some((id) => id.startsWith('gen_house'))) fail('describe did not build a house: ' + made);

  await page.click('#t-make');
  const grid = page.locator('#pGrid');
  const box = await grid.boundingBox();
  await page.mouse.move(box.x + 40, box.y + 40); await page.mouse.down(); await page.mouse.move(box.x + 120, box.y + 40, { steps: 5 }); await page.mouse.up();
  await page.click('#pTool button[data-v="fill"]'); await page.mouse.click(box.x + 200, box.y + 200);
  await page.click('#pCopyUp');
  await page.click('#addPropBtn');
  const custom = await page.evaluate(`${studio}.diorama.S.custom.length`);
  if (custom !== 1) fail('painted prop was not added');

  await page.click('#t-make'); await page.click('#makeMode button[data-v="recipe"]');
  await page.selectOption('#rRecipe', 'castle'); await page.click('#addPropBtn');

  const comp = await browser.newPage();
  comp.on('pageerror', (e) => errors.push(String(e)));
  await comp.goto(`${base}/tests/component.html`);
  await comp.waitForFunction("document.getElementById('a').diorama", null, { timeout: 30000 });
  await comp.evaluate("const d = document.getElementById('a').diorama; d.S.words.beats = []; d.changed();");
  const rec = await comp.evaluate("document.getElementById('a').record().then((o) => o.blob.size)");
  if (!(rec > 10000)) fail('recording was empty');

  if (errors.length) fail('page errors:\n' + errors.join('\n'));
  console.log('smoke test passed');
} finally {
  await browser.close();
  server.close();
}
