import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { chromium } from 'playwright-core';
import { verifySearchBuild } from '../scripts/verify-search-build.mjs';

const astro = 'node_modules/astro/bin/astro.mjs';
const outDir = '.astro/verification-dist';
const site = 'https://buildmetric.test';
const env = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', BUILDMETRIC_SITE: site };
let server;
let browser;
let origin;

const examples = {
  '/': [/5\.833/, /7\.875 US short tons/, '[name="length"]'],
  'concrete/concrete-calculator': [/1\.833/, /83 · 49\.8/, '[name="length"]'],
  'decking/deck-board-calculator': [/26 · 28/, /\$666\.00/, '[name="length"]'],
  'drywall/drywall-calculator': [/11 · 32/, /4 · 40/, '[name="length"]'],
  'fencing/fence-calculator': [/10\s+posts total/, /Fence sections\s+8/, '[name="length"]'],
  'flooring/flooring-calculator': [/9\s+cartons in one combined order/, /10 cartons/, '[name="length"]'],
  'insulation/insulation-calculator': [/27\s+bags/, /Minimum whole bags\s+26/, '[data-square-feet]'],
  'landscaping/mulch-calculator': [/1\.174/, /16 · 32/, '[name="length"]'],
  'landscaping/sod-calculator': [/843\.61 sq ft/, /\$435\.00/, '[data-dimension]'],
  'landscaping/topsoil-calculator': [/1\.852/, /25 bags/, '[name="length"]'],
  'logistics/freight-density-calculator': [/15\.714/, /2,200 lb/, '[name="length"]'],
  'masonry/brick-calculator': [/1,500 bricks/, /46 bags/, '[data-first]'],
  'masonry/retaining-wall-block-calculator': [/160 blocks/, /26 caps/, '#block-length'],
  'painting/paint-calculator': [/1\.896/, /1 gallon \+ 2 quarts/, '[name="length"]'],
  'paving/asphalt-calculator': [/16\.3125/, /Estimated truckloads\s+2/, '#takeoff'],
  'paving/paver-calculator': [/11\s+packs to order/, /40 ft³/, '[name="length"]'],
  'roofing/roofing-calculator': [/1,341\.64/, /45 bundles/, '[name="length"]'],
  'tiling/grout-calculator': [/1 bag/, /0\.9066/, '[data-square-feet]'],
  'tiling/tile-calculator': [/11\s+boxes to order/, /Whole grout packages\s+2/, '[name="length"]'],
  'wallpaper/wallpaper-calculator': [/3\s+rolls to order/, /Full-height strips\s+10/, '[name="wall-width"]'],
  'woodworking/plywood-cut-list-optimizer': [/1\s+sheet in this layout/, /67\.84%/, '[name="length"]'],
};

const calculatorRoutes = Object.keys(examples).map((key) => key === '/' ? '/' : '/calculators/' + key + '/');
const directoryPath = '/calculators/';
const informationRoutes = ['/about/', '/privacy-policy/', '/contact/', '/terms/', '/methodology/'];
const routes = [...calculatorRoutes, directoryPath, ...informationRoutes];
const spacedParagraphs = {
  '/': [
    'Method references include NIST’s customary unit tables and Penn State’s',
    'use the asphalt tonnage calculator to estimate',
  ],
  '/calculators/concrete/concrete-calculator/': [
    'References: Cemex concrete volume guidance, Heidelberg Materials ordering guidance, QUIKRETE mix data sheet, and Sakrete mix yields.',
  ],
  '/calculators/landscaping/topsoil-calculator/': [
    'Sources include the University of Alaska Cooperative Extension’s topsoil formula and Iowa State Extension’s',
  ],
  '/calculators/masonry/brick-calculator/': ['a supplier quote. See the worked example.'],
  '/calculators/masonry/retaining-wall-block-calculator/': ['a sample supplier quote are loaded. See the worked example.'],
  '/calculators/paving/asphalt-calculator/': ['See the FHWA estimating handbook for converting compacted volume to tonnage.'],
  '/calculators/roofing/roofing-calculator/': ['examples of varying bundle coverage and GAF’s guide to roofing squares.'],
};
const locations = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const controls = 'input:not([type=hidden]), select, textarea';

before(async () => {
  execFileSync(process.execPath, [astro, 'build', '--outDir', outDir], { env, stdio: 'inherit' });
  const verified = await verifySearchBuild(new URL('../' + outDir + '/', import.meta.url));
  assert.deepEqual(verified, { origin: site, pageCount: routes.length });

  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));
  origin = 'http://127.0.0.1:' + port;
  server = spawn(process.execPath, [astro, 'preview', '--ignore-lock', '--host', '127.0.0.1', '--port', String(port), '--outDir', outDir], {
    env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Astro preview did not start.')), 15000);
    server.stdout.on('data', (chunk) => {
      if (String(chunk).includes(origin)) {
        clearTimeout(timeout);
        resolve();
      }
    });
    server.stderr.pipe(process.stderr);
    server.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error('Astro preview exited with code ' + code));
    });
  });

  browser = await chromium.launch({
    ...(process.env.BUILDMETRIC_CHROME
      ? { executablePath: process.env.BUILDMETRIC_CHROME }
      : { channel: 'chrome' }),
  });
});

after(async () => {
  await browser?.close();
  server?.kill();
});

test('every rendered route has crawlable navigation, unique metadata, and working local links', async () => {
  const titles = new Set();
  const headings = new Set();
  const descriptions = new Set();
  const documents = new Map();
  const assets = new Set();
  const paths = (await readdir('src/pages', { recursive: true }))
    .filter((file) => file.endsWith('.astro') && file !== '404.astro')
    .map((file) => file === 'index.astro' ? '/' : '/' + file.replaceAll('\\', '/').replace(/\/index\.astro$/, '/').replace(/\.astro$/, '/'));
  assert.deepEqual([...routes].sort(), paths.sort());

  const page = await browser.newPage({ javaScriptEnabled: false });
  for (const path of routes) {
    const response = await page.goto(origin + path);
    assert.equal(response.status(), 200, path);
    assert.doesNotMatch(response.headers()['x-robots-tag'] ?? '', /noindex|nofollow/i);
    if (spacedParagraphs[path]) {
      const paragraphs = (await page.locator('main p').allTextContents())
        .map((paragraph) => paragraph.replace(/\s+/g, ' '));
      for (const fragment of spacedParagraphs[path]) {
        assert.ok(paragraphs.some((paragraph) => paragraph.includes(fragment)), path + ' is missing spaced text: ' + fragment);
      }
    }
    const entry = await page.evaluate(() => ({
      titles: [...document.querySelectorAll('title')].map((el) => el.textContent),
      headings: [...document.querySelectorAll('h1')].map((el) => el.textContent),
      description: document.querySelector('meta[name="description"]')?.content,
      canonicals: [...document.querySelectorAll('link[rel=canonical]')].map((el) => el.href),
      ogUrl: document.querySelector('meta[property="og:url"]')?.content,
      robots: document.querySelector('meta[name=robots]')?.content,
      schema: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent),
      ids: [...document.querySelectorAll('[id]')].map((el) => el.id),
      links: [...document.querySelectorAll('a[href]')].map((el) => el.href),
      assets: [...document.querySelectorAll('link[rel=stylesheet], link[rel=icon], script[src], img[src]')]
        .map((el) => el.href ?? el.src),
    }));
    documents.set(path, entry);
    for (const asset of entry.assets) if (new URL(asset).origin === origin) assets.add(asset);
    assert.equal(entry.titles.length, 1, path);
    assert.equal(entry.headings.length, 1, path);
    assert.ok(entry.description, path);
    titles.add(entry.titles[0]);
    headings.add(entry.headings[0]);
    descriptions.add(entry.description);
    assert.deepEqual(entry.canonicals, [site + path]);
    assert.equal(entry.ogUrl, site + path);
    assert.doesNotMatch(entry.robots ?? '', /noindex|nofollow/i);
    assert.equal(entry.ids.length, new Set(entry.ids).size, 'Duplicate IDs on ' + path);
    if (path === '/') {
      assert.equal(entry.schema.url, site + '/');
      assert.equal(await page.getByText('Browse all calculators', { exact: true }).count(), 0);
      assert.ok(await page.locator('.jm-hero a[href="/calculators/#landscaping"]').isVisible());
    } else {
      const breadcrumbs = calculatorRoutes.includes(path) ? ['/', directoryPath, path] : ['/', path];
      assert.deepEqual(entry.schema.itemListElement.map(({ item }) => item), breadcrumbs.map((crumb) => site + crumb));
      assert.deepEqual(entry.schema.itemListElement.map(({ name }) => name),
        await page.locator('.jm-breadcrumb a, .jm-breadcrumb [aria-current]').allTextContents());
    }

    for (const container of ['.jm-dropdown', '.jm-footer']) {
      const links = page.locator(container + ' .jm-group a');
      assert.deepEqual((await links.evaluateAll((items) => items.map((link) => link.pathname))).sort(), [...calculatorRoutes].sort());
      assert.equal(await page.locator(container + ' a[href="/calculators/"]').count(), 1);
      if (calculatorRoutes.includes(path)) assert.equal(await page.locator(container + ' .jm-group a[aria-current=page]').getAttribute('href'), path);
    }
    const footerPages = await page.locator('.jm-footer-meta nav a').evaluateAll((links) => links.map((link) => link.pathname));
    assert.deepEqual(footerPages, informationRoutes);
    if (path === directoryPath) {
      const toolLinks = await page.locator('main a.jm-tool').evaluateAll((links) => links.map((link) => link.pathname));
      assert.deepEqual(toolLinks.sort(), [...calculatorRoutes].sort());
      assert.equal(await page.locator('.jm-directory-search input').getAttribute('disabled'), null);
      assert.equal(await page.locator('.jm-nav-link').getAttribute('aria-current'), 'page');
    }
  }
  for (const [path, { links }] of documents) {
    for (const href of links) {
      const url = new URL(href);
      if (url.origin !== origin) continue;
      assert.ok(documents.has(url.pathname), path + ' links to ' + url.pathname);
      if (url.hash) assert.ok(documents.get(url.pathname).ids.includes(decodeURIComponent(url.hash.slice(1))), path + ' links to ' + url.hash);
    }
  }
  assert.equal(titles.size, routes.length);
  assert.equal(headings.size, routes.length);
  assert.equal(descriptions.size, routes.length);
  for (const asset of assets) assert.equal((await page.request.get(asset)).status(), 200, asset);

  const robots = await (await page.request.get(origin + '/robots.txt')).text();
  assert.equal(robots.trim(), 'User-agent: *\nDisallow:\nSitemap: ' + site + '/sitemap-index.xml');
  const index = await (await page.request.get(origin + '/sitemap-index.xml')).text();
  const listed = [];
  assert.ok(locations(index).length);
  for (const chunk of locations(index)) {
    const url = new URL(chunk);
    assert.equal(url.origin, site);
    const response = await page.request.get(origin + url.pathname);
    assert.equal(response.status(), 200);
    listed.push(...locations(await response.text()));
  }
  assert.deepEqual(listed.sort(), routes.map((path) => site + path).sort());
  assert.match(await readFile(outDir + '/favicon.svg', 'utf8'), /viewBox="0 0 64 64"/);
  const ico = await readFile(outDir + '/favicon.ico');
  assert.deepEqual([ico.readUInt16LE(4), ico[6], ico[22]], [2, 16, 32]);
  const png = await readFile(outDir + '/favicon-96.png');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [96, 96]);
  for (const path of ['/favicon.ico', '/favicon.svg', '/favicon-96.png']) assert.equal((await page.request.get(origin + path)).status(), 200);
  const missing = await page.goto(origin + '/missing-calculator/');
  assert.equal(missing.status(), 404);
  assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex');
  assert.equal(await page.locator('link[rel=canonical]').count(), 0);
  assert.equal(await page.locator('main a[href="/calculators/"]').count(), 1);
  await page.goto(origin + directoryPath + '?source=verification');
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), site + directoryPath);
  await page.close();
});

test('desktop hover and keyboard and mobile tap operate the shared navigation', async () => {
  const desktop = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await desktop.goto(origin);
  const trigger = desktop.locator('.jm-menu summary');
  const menu = desktop.locator('.jm-dropdown');
  await trigger.hover();
  assert.ok(await menu.isVisible());
  await menu.locator('a').first().hover();
  assert.ok(await menu.isVisible());
  await desktop.keyboard.press('Escape');
  assert.equal(await menu.isVisible(), false);
  await desktop.locator('h1').hover();
  await trigger.focus();
  await desktop.keyboard.press('Enter');
  await desktop.keyboard.press('Tab');
  assert.ok(await menu.locator('a').first().evaluate((link) => link === document.activeElement));
  await desktop.keyboard.press('Escape');
  assert.ok(await trigger.evaluate((summary) => summary === document.activeElement));
  await desktop.keyboard.press('Tab');
  assert.ok(await desktop.evaluate(() => !document.activeElement.closest('.jm-menu')));
  await trigger.click();
  assert.ok(await menu.isVisible());
  await trigger.click();
  assert.equal(await menu.isVisible(), false);
  await desktop.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mobile.goto(origin);
  await mobile.locator('.jm-menu summary').tap();
  assert.ok(await mobile.locator('.jm-dropdown').isVisible());
  await Promise.all([
    mobile.waitForURL('**/calculators/tiling/grout-calculator/', { timeout: 4000 }),
    mobile.locator('.jm-dropdown').getByRole('link', { name: 'Tile grout calculator' }).tap(),
  ]);
  assert.equal(new URL(mobile.url()).pathname, '/calculators/tiling/grout-calculator/');
  assert.equal(await mobile.locator('.jm-dropdown').isVisible(), false);
  await mobile.goto(origin + directoryPath);
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.locator('.jm-directory-nav').getByRole('link', { name: 'Landscaping', exact: true }).tap();
  assert.equal(new URL(mobile.url()).hash, '#landscaping');
  await mobile.close();
});

test('calculator directory search filters tools and category navigation clears the query', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin + directoryPath);
    const search = page.locator('#calculator-search');
    await search.fill('concrete');
    assert.deepEqual(await page.locator('main a.jm-tool:visible').evaluateAll((links) => links.map((link) => link.pathname)), [
      '/calculators/concrete/concrete-calculator/',
    ]);
    assert.equal(await page.locator('#calculator-search-status').innerText(), '1 calculator found.');

    await search.fill('not a material');
    assert.equal(await page.locator('main a.jm-tool:visible').count(), 0);
    assert.equal(await page.locator('#calculator-search-status').innerText(), 'No calculators found. Try a different material or task.');

    await page.locator('.jm-directory-nav').getByRole('link', { name: 'Landscaping', exact: true }).click();
    assert.equal(await search.inputValue(), '');
    assert.equal(await page.locator('main a.jm-tool:visible').count(), calculatorRoutes.length);
    assert.equal(new URL(page.url()).hash, '#landscaping');
  } finally {
    await page.close();
  }
});

test('gravel quote differences agree with the displayed cents', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    for (const [name, value] of Object.entries({ length: '9', width: '6', depth: '3', waste: '0', shrink: '0' })) {
      await page.locator(`[name="${name}"]`).fill(value);
    }
    await page.getByText('Compare supplier quotes', { exact: true }).click();
    await page.locator('[name=priceA]').fill('2');
    await page.locator('[name=priceB]').fill('2.008');
    await page.getByRole('button', { name: 'Calculate gravel' }).click();
    assert.match(await page.locator('#comparison').innerText(), /same estimated total/);
    await page.locator('[name=priceA]').fill('2.008');
    await page.locator('[name=priceB]').fill('2.012');
    await page.getByRole('button', { name: 'Calculate gravel' }).click();
    assert.match(await page.locator('#comparison').innerText(), /Supplier A is \$0\.01 lower/);
  } finally {
    await page.close();
  }
});

test('pavers round up only above an exact decimal purchase boundary', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin + '/calculators/paving/paver-calculator/');
    await page.locator('#mode').selectOption('known');
    await page.locator('[name=coverage]').fill('0.01');
    await page.locator('[name=area]').fill('0.14');
    await page.getByRole('button', { name: 'Calculate pavers' }).click();
    assert.match(await page.locator('.jm-worksheet aside').innerText(), /14\s+packs to order/);
    assert.doesNotMatch(await page.locator('.jm-worksheet aside').innerText(), /Estimated paver cost/);
    await page.locator('[name=area]').fill('0.140001');
    await page.getByRole('button', { name: 'Calculate pavers' }).click();
    assert.match(await page.locator('.jm-worksheet aside').innerText(), /15\s+packs to order/);
  } finally {
    await page.close();
  }
});

test('grout switches to the worked joint volume and rejects a zero denominator', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin + '/calculators/tiling/grout-calculator/');
    await page.locator('#method-select').selectOption('volume');
    await page.getByRole('button', { name: 'Load example' }).click();
    assert.match(await page.locator('#result-value').innerText(), /350\.01 cu in/);
    await page.locator('[data-dimension="joint"]').first().fill('1/0');
    await page.getByRole('button', { name: 'Calculate grout' }).click();
    assert.equal(await page.locator('#result-value').isVisible(), false);
    assert.match(await page.locator('#form-error').innerText(), /decimal or a fraction/);
  } finally {
    await page.close();
  }
});

test('brick takes mixed fractions in actual-size mode and validates opening deductions', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin + '/calculators/masonry/brick-calculator/');
    await page.getByRole('button', { name: 'Load example' }).click();
    await page.locator('#coverage-method').selectOption('dimensions');
    assert.equal(await page.locator('[data-dimension="length"]').inputValue(), '7 5/8');
    await page.getByRole('button', { name: 'Calculate bricks and mortar' }).click();
    assert.match(await page.locator('#results').innerText(), /6\.857.*bricks per sq ft/);
    await page.locator('[data-openings]').first().fill('161');
    await page.getByRole('button', { name: 'Calculate bricks and mortar' }).click();
    assert.match(await page.locator('#form-error').innerText(), /more opening area than measured wall area/i);
  } finally {
    await page.close();
  }
});

test('asphalt only shows the selected entry method and returns to quick mode on reset', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 580 } });
  try {
    await page.goto(origin + '/calculators/paving/asphalt-calculator/');
    const mode = page.locator('#entry-mode');
    const batch = page.locator('#batch');
    const quick = page.locator('#quick');
    assert.equal(await batch.isVisible(), false);
    assert.equal(await quick.isVisible(), true);
    for (const [name, value] of [['length', '30'], ['width', '12'], ['thickness', '2'], ['density', '145']]) {
      await quick.locator(`[name="${name}"]`).fill(value);
    }
    await page.getByRole('button', { name: 'Calculate asphalt' }).click();
    assert.equal(await page.locator('#order-tons').textContent(), '4.35');
    await mode.selectOption('batch');
    assert.equal(await batch.isVisible(), true);
    assert.equal(await quick.isVisible(), false);
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await batch.waitFor({ state: 'hidden' });
    assert.equal(await mode.inputValue(), 'quick');
    assert.equal(await quick.isVisible(), true);
  } finally {
    await page.close();
  }
});

test('reset hides and disables inputs from the previous calculator mode', async () => {
  const page = await browser.newPage();
  try {
    for (const [path, selector, value, field] of [
      ['paving/paver-calculator', '#mode', 'known', '[name="area"]'],
      ['wallpaper/wallpaper-calculator', '#match', 'straight', '[name="repeat"]'],
      ['painting/paint-calculator', '[name="primer-scope"]', 'spot', '[name="primer-area"]'],
    ]) {
      await page.goto(origin + '/calculators/' + path + '/');
      if (path.startsWith('painting/')) await page.getByText('Estimate primer separately', { exact: true }).click();
      await page.locator(selector).selectOption(value);
      assert.equal(await page.locator(field).isEnabled(), true);
      await page.getByRole('button', { name: 'Reset', exact: true }).click();
      await page.locator(field + ':disabled').waitFor({ state: 'attached' });
      assert.equal(await page.locator(field).isVisible(), false);
    }
  } finally {
    await page.close();
  }
});

for (const [key, [primary, secondary, requiredField]] of Object.entries(examples)) {
  const path = key === '/' ? '/' : '/calculators/' + key + '/';
  test(path + ' example, invalid input, reset, print, and responsive worksheet', async () => {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(3500);
    await page.addInitScript(() => { window.print = () => { document.body.dataset.printed = 'yes'; }; });
    try {
      await page.goto(origin + path);
      const worksheet = page.locator('.jm-worksheet');
      const form = worksheet.locator('form').first();
      const output = worksheet.locator(':scope > aside').first();
      assert.ok(
        (await worksheet.evaluate((element) => element.getBoundingClientRect().width / innerWidth)) >= 0.94,
        path + ' should use the available desktop canvas',
      );
      const example = form.getByRole('button', { name: 'Load example', exact: true });
      const first = form.locator(controls).filter({ visible: true }).first();
      const heading = form.getByRole('heading', { level: 2 }).first();
      const calculate = form.locator('button[type="submit"]');
      const reset = form.getByRole('button', { name: 'Reset', exact: true });
      const assertAboveFold = async (height) => {
        for (const locator of [heading, example, first, calculate, reset]) {
          const box = await locator.boundingBox();
          assert.ok(box && box.y >= 0 && box.y + box.height <= height, await locator.evaluate((element) => element.outerHTML));
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      };
      await assertAboveFold(768);
      assert.ok((await output.boundingBox()).x > (await form.boundingBox()).x);
      await page.setViewportSize({ width: 1280, height: 580 });
      await assertAboveFold(580);
      const formBox = await form.boundingBox();
      assert.ok(formBox.y + formBox.height <= 581, path);
      await page.setViewportSize({ width: 390, height: 844 });
      await assertAboveFold(844);
      assert.ok((await output.boundingBox()).y > (await form.boundingBox()).y);

      const initial = await output.innerText();
      const print = output.getByRole('button', { name: /print/i });
      await example.tap();
      await print.waitFor({ state: 'visible' });
      const result = await output.innerText();
      assert.match(result, primary);
      assert.match(result, secondary);
      assert.notEqual(result, initial);
      const field = form.locator(requiredField).filter({ visible: true }).first();
      await field.fill('');
      assert.doesNotMatch(await output.innerText(), primary);
      await form.locator('button[type=submit]').first().click();
      assert.doesNotMatch(await output.innerText(), primary);
      await example.tap();
      await print.waitFor({ state: 'visible' });
      assert.equal(await output.innerText(), result);

      await print.click();
      assert.equal(await page.locator('body').getAttribute('data-printed'), 'yes');
      await page.emulateMedia({ media: 'print' });
      assert.equal(await page.locator('.jm-header').isVisible(), false);
      assert.ok(await output.isVisible());
      await page.emulateMedia({ media: 'screen' });

      await form.getByRole('button', { name: 'Reset', exact: true }).click();
      await print.waitFor({ state: 'hidden' });
      assert.doesNotMatch(await output.innerText(), primary);
      const addRow = form.getByRole('button', { name: /add (?:an |a )?(?:area|room|surface|lawn|wall|pour|gate|roof|floor|tiled|handling|part)/i }).first();
      if (await addRow.count()) {
        const count = await form.locator(controls).filter({ visible: true }).count();
        await addRow.click();
        assert.ok(await form.locator(controls).filter({ visible: true }).count() > count);
        await form.getByRole('button', { name: /remove/i }).last().click();
        assert.equal(await form.locator(controls).filter({ visible: true }).count(), count);
      }
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  });
}
