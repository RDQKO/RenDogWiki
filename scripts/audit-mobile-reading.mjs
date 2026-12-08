// Local browser comparison: run on main, then pass its results.json as AUDIT_READING_BASELINE.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const output = path.resolve(process.env.AUDIT_OUTPUT_DIR || '/tmp/rdwiki-mobile-reading');
const baseline = process.env.AUDIT_READING_BASELINE
  ? JSON.parse(await readFile(process.env.AUDIT_READING_BASELINE, 'utf8')) : null;
const env = { ...process.env, DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:6543/postgres', DB_SSL: 'disable',
  JWT_SECRET: 'local-audit-build-secret-2026', MANAGE_DELETE_PASSWORD: 'local-audit-delete', ABLY_API_KEY: '', NEXT_TELEMETRY_DISABLED: '1', AUDIT_RESPONSIVE_PREVIEW: '1' };
const servers = [], results = [], errors = [];
let browser;
async function start(args, marker) {
  const child = spawn(process.execPath, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const server = { child, log: '' }; servers.push(server);
  child.stdout.on('data', chunk => { server.log += chunk; });
  child.stderr.on('data', chunk => { server.log += chunk; });
  for (let i = 0; i < 600; i++) {
    if (server.log.includes(marker)) return;
    if (child.exitCode !== null) throw new Error(server.log);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(server.log);
}
async function capture(page, name) { await page.screenshot({ path: path.join(output, name + '.png') }); }
async function metrics(page) {
  return page.evaluate(() => {
    const scope = document.querySelector('.wiki-read-mobile-scope');
    const describe = el => {
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      return { width: r.width, height: r.height, font: s.fontSize, line: s.lineHeight, weight: s.fontWeight,
        padding: s.padding, margin: s.margin, color: s.color, background: s.backgroundColor };
    };
    const paragraphs = [...scope.querySelectorAll('p')];
    const table = scope.querySelector('.rdwiki-table-block');
    const visible = el => el.getBoundingClientRect().width > 0;
    return {
      width: innerWidth, theme: document.documentElement.dataset.theme,
      overflow: document.documentElement.scrollWidth > innerWidth,
      header: describe(document.querySelector('header')), main: describe(document.querySelector('main')),
      title: describe(document.querySelector('.wiki-content-title-row')),
      body: describe(scope), prose: describe(paragraphs[0]), blank: describe(paragraphs[1]),
      paragraphs: paragraphs.map(describe), leaves: [...scope.querySelectorAll('[data-wiki-leaf]')].map(describe),
      headings: [...scope.querySelectorAll('.wiki-document-heading')].map(describe),
      box: describe(scope.querySelector('.info-box')), table: describe(table),
      rows: [...table.querySelectorAll('tr')].map(describe),
      headerOutside: [...document.querySelectorAll('header button,header a')].filter(visible).some(el => {
        const r = el.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1;
      }),
      floats: [...document.querySelectorAll('button')].filter(el => ['목차 열기','상단으로 이동','하단으로 이동','자주 묻는 질문'].includes(el.getAttribute('aria-label')) && visible(el)).map(describe),
    };
  });
}
try {
  await mkdir(output, { recursive: true });
  await rm(new URL('../.next/cache/fetch-cache', import.meta.url), { recursive: true, force: true });
  await start(['scripts/local-audit-db.mjs'], 'fixture ready');
  await start(['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3200'], 'Ready');
  const { chromium } = await import(process.env.AUDIT_PLAYWRIGHT_MODULE || 'playwright');
  const options = { headless: true };
  if (process.env.AUDIT_CHROMIUM_MODULE) {
    const { default: runtime } = await import(process.env.AUDIT_CHROMIUM_MODULE);
    options.executablePath = await runtime.executablePath(); options.args = runtime.args;
  }
  browser = await chromium.launch(options);
  const context = await browser.newContext({ viewport: { width: 391, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:3200/wiki?id=92', { waitUntil: 'networkidle' });
  await page.locator('[data-wiki-text="body"]').first().waitFor();
  for (const theme of ['light', 'dark']) {
    if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('.wiki-theme-switch').click();
    for (const width of [320,360,375,391,430,600,768,769,820,1024,1366,1920]) {
      await page.setViewportSize({ width, height: 812 });
      await page.waitForTimeout(180); await page.evaluate(() => document.fonts.ready);
      const result = await metrics(page); results.push(result);
      assert.equal(result.overflow, false, `${theme} ${width}: page overflow`);
      assert.equal(result.headerOutside, false, `${theme} ${width}: header control outside viewport`);
      const before = baseline?.results.find(r => r.width === width && r.theme === theme);
      if (before && width > 768) assert.deepEqual(result, before, `${theme} ${width}: desktop/tablet styles changed`);
      if (before && width <= 768) {
        assert.equal(result.prose.font, '14px');
        assert.ok(result.prose.height < before.prose.height * .9, `${width}: prose should fit more text`);
        assert.ok(result.table.height < before.table.height * .85, `${width}: table density should improve`);
        assert.ok(result.box.height < before.box.height * .9, `${width}: callout density should improve`);
        assert.ok(result.blank.height < before.blank.height * .6, `${width}: empty lines should be compact`);
        assert.ok(result.leaves.every(el => parseFloat(el.font) >= 12), 'small notes remain legible');
        assert.equal(result.header.height, 84);
      }
      if ([391,1366].includes(width)) {
        await page.locator('#wiki-scroll-root').evaluate(el => { el.scrollTop = 0; });
        await capture(page, `reading-${theme}-${width}`);
      }
      if (width === 391) {
        await page.locator('.rdwiki-table-block').evaluate(el => {
          const root = document.querySelector('#wiki-scroll-root');
          root.scrollTop += el.getBoundingClientRect().top - root.getBoundingClientRect().top - 8;
        });
        await page.waitForTimeout(120); await capture(page, `commands-${theme}-${width}`);
      }
    }
  }
  await page.setViewportSize({ width: 391, height: 812 });
  await page.goto('http://127.0.0.1:3200/wiki?id=76', { waitUntil: 'networkidle' });
  const table = page.locator('.rdwiki-table-block');
  await table.scrollIntoViewIfNeeded();
  assert.ok(await table.evaluate(el => el.scrollWidth > el.clientWidth), 'wide tables remain scrollable');
  await table.evaluate(el => { el.scrollLeft = el.scrollWidth; });
  assert.ok(await table.evaluate(el => el.scrollLeft > 0));
  await capture(page, 'wide-table-mobile');
  await page.getByRole('button', { name: '목차 열기', exact: true }).click();
  const toc = page.getByRole('dialog', { name: '목차', exact: true }); await toc.waitFor();
  assert.equal(await toc.locator('.rd-toc-icon img').first().evaluate(el => el.getBoundingClientRect().width), 34);
  await toc.locator('[data-toc-index]').filter({ hasText: '장비 비교표' }).click(); await toc.waitFor({ state: 'detached' });
  assert.ok(await page.locator('#wiki-scroll-root').evaluate(el => el.scrollTop > 100));
  await page.locator('#wiki-scroll-root').evaluate(el => { el.scrollTop = el.scrollHeight; });
  const gap = await page.evaluate(() => document.querySelector('#wiki-scroll-root').getBoundingClientRect().bottom - [...document.querySelectorAll('.wiki-read-mobile-scope p')].at(-1).getBoundingClientRect().bottom);
  assert.ok(gap >= 80, 'bottom spacing remains available below the final paragraph');
  for (const width of [320,391,768]) {
    await page.setViewportSize({ width, height: 812 });
    await page.goto('http://127.0.0.1:3200/', { waitUntil: 'networkidle' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'mobile home has no horizontal overflow');
    const controlsFit = () => page.locator('header').evaluate(el => {
      const header = el.getBoundingClientRect();
      return [...el.querySelectorAll('button,a,input')].filter(node => node.getBoundingClientRect().width > 0).filter(node => {
        const r = node.getBoundingClientRect();
        return r.left < -1 || r.right > innerWidth + 1 || r.top < header.top - 1 || r.bottom > header.bottom + 1;
      }).map(node => ({ label: node.getAttribute('aria-label') || node.className, rect: node.getBoundingClientRect().toJSON() }));
    });
    assert.deepEqual(await controlsFit(), [], `${width}: navigation fits inside the shorter header`);
    await page.getByRole('button', { name: '검색 열기', exact: true }).click();
    await capture(page, `search-mobile-${width}`);
    assert.deepEqual(await controlsFit(), [], `${width}: search fits inside the shorter header`);
    await page.getByRole('button', { name: '검색 닫기', exact: true }).click();
    if (width === 391) await capture(page, 'home-mobile');
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, cases: results.length, desktopCompared: baseline ? results.filter(r => r.width > 768).length : 0, output }));
} finally {
  await writeFile(path.join(output, 'results.json'), JSON.stringify({ results, errors }, null, 2));
  await writeFile(path.join(output, 'servers.log'), servers.map(s => s.log).join('\n'));
  await browser?.close(); servers.forEach(s => s.child.kill('SIGTERM'));
}
