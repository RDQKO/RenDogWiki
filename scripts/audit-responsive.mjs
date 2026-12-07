// Local browser audit. Install Playwright outside the application dependencies, then run:
// AUDIT_PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node scripts/audit-responsive.mjs
// An optional AUDIT_CHROMIUM_MODULE may provide executablePath() and args for constrained hosts.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const output = path.resolve(process.env.AUDIT_OUTPUT_DIR || '/tmp/rdwiki-responsive');
const base = 'http://127.0.0.1:3200';
const env = { ...process.env, DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:6543/postgres', DB_SSL: 'disable',
  JWT_SECRET: 'local-audit-build-secret-2026', MANAGE_DELETE_PASSWORD: 'local-audit-delete', ABLY_API_KEY: '', NEXT_TELEMETRY_DISABLED: '1', AUDIT_RESPONSIVE_PREVIEW: '1' };
const children = [];
const logs = [];
const results = [];
const errors = [];
let browser;
function start(args) {
  const child = spawn(process.execPath, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const state = { child, text: '' }; logs.push(state);
  child.stdout.on('data', chunk => { state.text += chunk; });
  child.stderr.on('data', chunk => { state.text += chunk; });
  return state;
}
async function ready(state, marker) {
  for (let i = 0; i < 600; i++) {
    if (state.text.includes(marker)) return;
    if (state.child.exitCode !== null) throw new Error(state.text);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(state.text);
}
async function capture(page, name) { await page.screenshot({ path: path.join(output, name + '.png') }); }
async function measure(page) {
  return page.evaluate(() => {
    const rect = element => element?.getBoundingClientRect().toJSON();
    const button = label => [...document.querySelectorAll('button')].find(el => el.getAttribute('aria-label') === label);
    const shown = element => Boolean(element && element.getBoundingClientRect().width && getComputedStyle(element).visibility !== 'hidden');
    const faq = button('자주 묻는 질문');
    return {
      width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth,
      header: rect(document.querySelector('header')), main: rect(document.querySelector('main')),
      category: shown(button('카테고리 열기')), admin: shown(button('메뉴 열기')),
      sidebar: shown(document.querySelector('.wiki-sidebar-desktop')),
      toc: rect(button('목차 열기')), up: rect(button('상단으로 이동')), down: rect(button('하단으로 이동')), faq: rect(faq),
      paragraph: parseFloat(getComputedStyle(document.querySelector('[data-wiki-text="body"]')).fontSize),
      customFonts: [...document.querySelectorAll('p [data-wiki-inline-font="custom"]')].map(el => parseFloat(getComputedStyle(el).fontSize)),
      titleClipped: [...document.querySelectorAll('.wiki-title-color')].some(el => el.scrollWidth > el.clientWidth + 1),
      buttonsOutside: [...document.querySelectorAll('header button, header a')].filter(shown).some(el => { const r = el.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }),
    };
  });
}
try {
  await mkdir(output, { recursive: true });
  await rm(new URL('../.next/cache/fetch-cache', import.meta.url), { recursive: true, force: true });
  await ready(start(['scripts/local-audit-db.mjs']), 'fixture ready');
  await ready(start(['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3200']), 'Ready');
  const { chromium } = await import(process.env.AUDIT_PLAYWRIGHT_MODULE || 'playwright');
  const options = { headless: true };
  if (process.env.AUDIT_CHROMIUM_MODULE) {
    const { default: runtime } = await import(process.env.AUDIT_CHROMIUM_MODULE);
    options.executablePath = await runtime.executablePath(); options.args = runtime.args;
  }
  browser = await chromium.launch(options);
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/wiki?id=76', { waitUntil: 'networkidle', timeout: 120000 });
  await page.locator('[data-wiki-text="body"]').first().waitFor();
  for (const [width, height] of [[320,676],[360,800],[375,812],[430,932],[768,1024],[820,1180],[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[844,390]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(120);
    const result = await measure(page); results.push(result);
    assert.equal(result.overflow, false, `${width}: page overflow`);
    assert.equal(result.buttonsOutside, false, `${width}: header button outside viewport`);
    assert.equal(result.sidebar, width >= 1440, `${width}: category sidebar visibility`);
    assert.equal(result.category, width < 1440, `${width}: category toggle visibility`);
    assert.equal(result.admin, width > 768, `${width}: mobile admin button`);
    assert.ok(result.main.width >= Math.min(width - 22, 720), `${width}: reading column too narrow`);
    if (width <= 768) {
      assert.equal(result.paragraph, 15);
      assert.equal(result.titleClipped, false, `${width}: title clipped`);
      assert.ok(result.customFonts.every(size => size >= 13 && size <= 26), `${width}: custom text scale`);
    }
    if (width < 1200) {
      assert.equal(result.faq.width, 38); assert.equal(result.faq.height, 38);
      assert.equal(result.toc.width, 38); assert.equal(result.up.width, 38);
      assert.ok(result.toc.bottom <= result.up.top && result.up.bottom <= result.down.top && result.down.bottom + 7 <= result.faq.top, `${width}: floating controls overlap`);
      assert.ok(Math.abs(result.faq.right - result.down.right) < 1, `${width}: floating controls alignment`);
    }
    if ([320,375,1366,1920].includes(width)) await capture(page, `wiki-light-${width}`);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  const category = page.getByRole('button', { name: '카테고리 열기', exact: true });
  await category.click();
  const drawer = page.getByRole('dialog', { name: '카테고리', exact: true });
  await drawer.waitFor();
  const drawerRect = await drawer.boundingBox(); assert.ok(drawerRect.x >= 0 && drawerRect.y >= 0 && drawerRect.height <= 812);
  const tree = page.locator('#wiki-category-drawer > div').last();
  const treeBox = await tree.boundingBox(); await page.mouse.move(treeBox.x + 50, treeBox.y + 70); await page.mouse.wheel(0, 600);
  await page.waitForTimeout(100); assert.ok(await tree.evaluate(el => el.scrollTop > 0), 'category list scrolls inside the panel');
  assert.notEqual(await page.evaluate(() => document.body.style.touchAction), 'none');
  await capture(page, 'category-mobile');
  await page.keyboard.press('Escape'); await drawer.waitFor({ state: 'detached' });
  assert.equal(await category.evaluate(el => el === document.activeElement), true, 'category focus restored');
  await category.click(); await page.setViewportSize({ width: 1440, height: 900 }); await drawer.waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: '목차 열기', exact: true }).click();
  const toc = page.getByRole('dialog', { name: '목차', exact: true }); await toc.waitFor();
  await capture(page, 'toc-mobile');
  await toc.locator('[data-toc-index]').filter({ hasText: '장비 비교표' }).click(); await toc.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelector('#wiki-scroll-root').scrollTop > 100);
  await capture(page, 'toc-after-navigation');
  const table = page.locator('.rdwiki-table-block'); await table.scrollIntoViewIfNeeded();
  assert.ok(await table.evaluate(el => el.scrollWidth > el.clientWidth), 'wide table keeps its horizontal scroll area');
  await table.evaluate(el => { el.scrollLeft = el.scrollWidth; }); assert.ok(await table.evaluate(el => el.scrollLeft > 0));
  await capture(page, 'table-mobile');
  await page.locator('.price-table-card').first().scrollIntoViewIfNeeded(); await capture(page, 'components-mobile');
  await page.getByRole('button', { name: '상단으로 이동', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('#wiki-scroll-root').scrollTop < 2, undefined, { timeout: 4000 });
  assert.ok(await page.locator('#wiki-scroll-root').evaluate(el => el.scrollTop < 2), 'top control scrolls the document');
  await page.getByRole('button', { name: '자주 묻는 질문', exact: true }).click();
  const faq = page.locator('#floating-faq-panel'); await faq.waitFor();
  const faqBox = await faq.boundingBox(); assert.ok(faqBox.x >= 0 && faqBox.y >= 0 && faqBox.x + faqBox.width <= 375);
  await capture(page, 'faq-mobile'); await page.keyboard.press('Escape');
  await page.locator('.wiki-theme-switch').click(); await page.waitForTimeout(200);
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark'); await capture(page, 'wiki-dark-375');
  await page.getByRole('button', { name: '검색 열기', exact: true }).click();
  await page.locator('header input[type=text]').fill('테스트'); await page.waitForTimeout(1000); await capture(page, 'search-mobile');
  await page.getByRole('button', { name: '검색 닫기', exact: true }).click();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('button', { name: '목차 열기', exact: true }).click();
  const landscape = await page.getByRole('dialog', { name: '목차', exact: true }).boundingBox(); assert.ok(landscape.y >= 0 && landscape.y + landscape.height <= 390);
  await capture(page, 'toc-landscape'); await page.keyboard.press('Escape');
  for (const width of [320,375,768,1366]) {
    await page.setViewportSize({ width, height: 900 }); await page.goto(base + '/', { waitUntil: 'networkidle' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `home ${width}: overflow`);
    assert.equal(await page.getByRole('button', { name: '메뉴 열기', exact: true }).isVisible(), width > 768);
    await capture(page, `home-dark-${width}`);
  }
  assert.deepEqual(errors, [], 'browser runtime errors');
  console.log(JSON.stringify({ passed: true, viewports: results.length, screenshots: output, errors }));
} finally {
  await writeFile(path.join(output, 'results.json'), JSON.stringify({ results, errors }, null, 2));
  await writeFile(path.join(output, 'servers.log'), logs.map(log => log.text).join('\n'));
  await browser?.close();
  children.forEach(child => child.kill('SIGTERM'));
}
