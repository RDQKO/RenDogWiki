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
async function capture(page, name) { await page.waitForTimeout(200); await page.screenshot({ path: path.join(output, name + '.png') }); }

async function auditCategorySizing(page) {
  await page.goto(base + '/wiki?id=79', { waitUntil: 'networkidle', timeout: 120000 });
  for (const theme of ['light', 'dark']) {
    if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('.wiki-site-header button.theme').click();
    for (const width of [320, 375, 768, 1366, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      let scope = page.locator('.wiki-sidebar-desktop');
      let drawer;
      if (width < 1680) {
        await page.getByRole('button', { name: '카테고리 열기', exact: true }).click();
        drawer = page.getByRole('dialog', { name: '카테고리', exact: true });
        await drawer.waitFor();
        await drawer.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished.catch(() => {}))));
        scope = drawer.locator('.wiki-category-panel');
        const expected = Math.min(387.2, (width - 24) * .88);
        assert.ok(Math.abs((await drawer.boundingBox()).width - expected) < 1, 'category drawer is 1.1 times its former width');
      } else {
        assert.ok(Math.abs((await scope.boundingBox()).width - 387.2) < 1);
      }
      const data = await scope.evaluate(el => {
        const visible = node => node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0;
        const images = [...el.querySelectorAll('.wiki-category-icon-img,.wiki-doc-icon-img')].filter(visible).map(node => ({ width: node.getBoundingClientRect().width, left: node.getBoundingClientRect().left }));
        const labels = [...el.querySelectorAll('.wiki-category-label-text,.doc-title')].filter(visible).map(node => parseFloat(getComputedStyle(node).fontSize));
        const boxes = [...el.querySelectorAll('.wiki-cat-icon-token,.wiki-doc-icon-token')].filter(visible).map(node => node.getBoundingClientRect().width);
        const emojis = [...el.querySelectorAll('.wiki-category-icon-emoji,.wiki-doc-icon-emoji')].filter(visible).map(node => parseFloat(getComputedStyle(node).fontSize));
        return { images, labels, boxes, emojis, overflow: el.scrollWidth > el.clientWidth + 1 };
      });
      assert.ok(data.images.length >= 4, 'include root, two child levels and a nested document');
      assert.ok(data.images.every(icon => icon.width === 32), 'all tree depths use the same image size');
      assert.ok(new Set(data.images.map(icon => Math.round(icon.left))).size >= 3, 'indentation still communicates tree depth');
      assert.ok(data.labels.every(size => Math.abs(size - 14.3) < .01), 'all tree depths use the same font size');
      assert.ok(data.boxes.every(size => size === 42), 'image and emoji containers share one size');
      assert.ok(data.emojis.length > 0 && data.emojis.every(size => Math.abs(size - 26.4) < .01), 'emoji sizes match at every level');
      assert.equal(data.overflow, false, 'nested content stays inside its panel');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      results.push({ theme, width, images: data.images.length, font: data.labels[0], icon: data.images[0].width });
      await capture(page, `category-uniform-${theme}-${width}`);
      if (drawer) { await page.keyboard.press('Escape'); await drawer.waitFor({ state: 'detached' }); }
    }
  }
}

async function measure(page) {
  return page.evaluate(() => {
    const rect = element => element?.getBoundingClientRect().toJSON();
    const button = label => [...document.querySelectorAll('button')].find(el => el.getAttribute('aria-label') === label && el.getBoundingClientRect().width);
    const shown = element => Boolean(element && element.getBoundingClientRect().width && getComputedStyle(element).visibility !== 'hidden');
    const faq = button('자주 묻는 질문');
    return {
      width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth,
      header: rect(document.querySelector('header')), main: rect(document.querySelector('main')),
      category: shown(button('카테고리 열기')), admin: shown(button('메뉴 열기')),
      sidebar: shown(document.querySelector('.wiki-sidebar-desktop')),
      toc: rect(button('목차 열기')), up: rect(button('상단으로 이동')), down: rect(button('하단으로 이동')), faq: rect(faq),
      faqLabelVisible: faq?.innerText.includes('자주 묻는 질문') && faq.scrollWidth <= faq.clientWidth,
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
  if (process.env.AUDIT_CATEGORY_ONLY === '1') {
    await auditCategorySizing(page);
  } else {
  await page.goto(base + '/wiki?id=76', { waitUntil: 'networkidle', timeout: 120000 });
  await page.locator('[data-wiki-text="body"]').first().waitFor();
  for (const [width, height] of [[320,676],[360,800],[375,812],[430,932],[768,1024],[820,1180],[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[844,390]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(120);
    const result = await measure(page); results.push(result);
    assert.equal(result.overflow, false, `${width}: page overflow`);
    assert.equal(result.buttonsOutside, false, `${width}: header button outside viewport`);
    assert.equal(result.sidebar, width >= 1680, `${width}: category sidebar visibility`);
    assert.equal(result.category, width < 1680, `${width}: category toggle visibility`);
    assert.equal(result.admin, width > 768, `${width}: mobile admin button`);
    assert.ok(result.main.width >= Math.min(width - 22, 720), `${width}: reading column too narrow`);
    if (width <= 768) {
      assert.equal(result.paragraph, 14);
      assert.equal(result.titleClipped, false, `${width}: title clipped`);
      assert.ok(result.customFonts.every(size => size >= 12 && size <= 22), `${width}: custom text scale`);
    }
    if (width < 1200) {
      assert.ok(result.faqLabelVisible && result.faq.left >= 0, `${width}: FAQ label hidden or clipped`);
      assert.equal(result.faq.height, 38);
      assert.equal(result.toc.width, 38); assert.equal(result.up.width, 38);
      assert.ok(result.toc.bottom <= result.up.top && result.up.bottom <= result.down.top && result.down.bottom + 7 <= result.faq.top, `${width}: floating controls overlap`);
      assert.ok(Math.abs(result.faq.right - result.down.right) < 1, `${width}: floating controls alignment`);
    }
    if ([320,375,1366,1920].includes(width)) await capture(page, `wiki-light-${width}`);
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  const edge = page.getByRole('button', { name: '카테고리 열기', exact: true });
  const edgeBox = await edge.boundingBox(); assert.equal(edgeBox.x,0); assert.ok(Math.abs(edgeBox.y+edgeBox.height/2-450)<1);
  assert.equal(await page.locator('header button[aria-controls="wiki-category-drawer"]').isVisible(),false);
  await edge.click();
  const laptopDrawer = page.getByRole('dialog',{name:'카테고리',exact:true}); await laptopDrawer.waitFor();
  assert.notEqual(await laptopDrawer.evaluate(el=>getComputedStyle(el).animationName),'none','category opening animation');
  await laptopDrawer.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
  assert.ok(Math.abs((await laptopDrawer.boundingBox()).width-387.2)<1);
  await capture(page,'category-laptop');
  await page.getByTitle('카테고리 접기',{exact:true}).click();
  await page.locator('#wiki-category-drawer[data-state=closing]').waitFor();
  assert.match(await laptopDrawer.evaluate(el=>getComputedStyle(el).animationName),/slide-out/,'category closing animation');
  await page.getByRole('dialog',{name:'카테고리',exact:true}).waitFor({state:'detached'});
  assert.equal(await edge.evaluate(el=>el===document.activeElement),true);
  await page.setViewportSize({ width: 375, height: 812 });
  const category = page.getByRole('button', { name: '카테고리 열기', exact: true });
  await category.click();
  const drawer = page.getByRole('dialog', { name: '카테고리', exact: true });
  await drawer.waitFor();
  await drawer.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
  const drawerRect = await drawer.boundingBox(); assert.ok(drawerRect.x >= 0 && drawerRect.y >= 0 && drawerRect.height <= 812);
  assert.ok(Math.abs(drawerRect.width-308.88)<1,'mobile category panel grows by 1.1');
  const tree = page.locator('#wiki-category-drawer > div').last();
  const treeBox = await tree.boundingBox(); await page.mouse.move(treeBox.x + 50, treeBox.y + 70); await page.mouse.wheel(0, 600);
  await page.waitForTimeout(100); assert.ok(await tree.evaluate(el => el.scrollTop > 0), 'category list scrolls inside the panel');
  assert.notEqual(await page.evaluate(() => document.body.style.touchAction), 'none');
  await capture(page, 'category-mobile');
  await page.keyboard.press('Escape'); await drawer.waitFor({ state: 'detached' });
  assert.equal(await category.evaluate(el => el === document.activeElement), true, 'category focus restored');
  await page.emulateMedia({reducedMotion:'reduce'});
  await category.click(); await drawer.waitFor();
  assert.equal(await drawer.evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.keyboard.press('Escape'); await drawer.waitFor({state:'detached'});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await category.click(); await page.setViewportSize({ width: 1680, height: 900 }); await drawer.waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: '목차 열기', exact: true }).click();
  const toc = page.getByRole('dialog', { name: '목차', exact: true }); await toc.waitFor();
  const tocFont = await page.locator('.wiki-toc-panel .rd-toc-text').first().evaluate(el => ({family:getComputedStyle(el).fontFamily,weight:getComputedStyle(el).fontWeight}));
  const desktopFont = await page.locator('.wiki-toc-sidebar .rd-toc-text').first().evaluate(el => ({family:getComputedStyle(el).fontFamily,weight:getComputedStyle(el).fontWeight}));
  assert.deepEqual(tocFont,desktopFont,'compact TOC keeps the desktop typography');
  assert.equal(await toc.locator('.rd-toc-icon img').first().evaluate(el=>el.getBoundingClientRect().width),34,'TOC section image scales by 1.3');
  assert.equal(await toc.locator('.rd-toc-doc-icon > span').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)),39,'TOC document emoji scales by 1.3');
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
  await page.locator('.wiki-site-header button.theme').click(); await page.waitForTimeout(200);
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark'); await capture(page, 'wiki-dark-375');
  await page.getByRole('button', { name: '검색 열기', exact: true }).click();
  await page.locator('header input[type=text]').fill('테스트'); await page.waitForTimeout(1000); await capture(page, 'search-mobile');
  await page.getByRole('button', { name: '검색 닫기', exact: true }).click();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('button', { name: '목차 열기', exact: true }).click();
  const landscape = await page.getByRole('dialog', { name: '목차', exact: true }).boundingBox(); assert.ok(landscape.y >= 0 && landscape.y + landscape.height <= 390);
  await capture(page, 'toc-landscape'); await page.keyboard.press('Escape');
  // Selected rows keep their background without the old green stripe; resized icons keep their real size.
  await page.setViewportSize({width:1920,height:900});
  await page.goto(base+'/wiki?id=79',{waitUntil:'networkidle'});
  const nested = page.locator('.wiki-sidebar-desktop [data-kind="doc"][data-docid="79"]');
  await nested.waitFor();
  assert.equal(await nested.evaluate(el=>el.classList.contains('active')),true);
  assert.equal(await nested.evaluate(el=>getComputedStyle(el).boxShadow),'none','selected document has no inset accent stripe');
  const markers=await page.locator('.wiki-sidebar-desktop :is(.wiki-nav-item,.wiki-doc-item)').evaluateAll(items=>items.map(el=>({content:getComputedStyle(el,'::before').content,display:getComputedStyle(el,'::before').display})));
  assert.ok(markers.length>=2); assert.ok(markers.every(m=>m.content==='none' && m.display==='none'),'category and document accent stripes are removed');
  assert.equal(await page.locator('.wiki-toc-sidebar .rd-toc-doc-icon img').first().evaluate(el=>el.getBoundingClientRect().width),31,'TOC document image scales by 1.3');
  await capture(page,'nested-selection-desktop');
  const rootIcon=await page.locator('.wiki-sidebar-desktop .wiki-category-icon-img').first().evaluate(el=>el.getBoundingClientRect().width);
  assert.equal(rootIcon,32);
  const scrollRoot=page.locator('#wiki-scroll-root');
  await scrollRoot.evaluate(el=>{el.scrollTop=el.scrollHeight;});
  const bottomGap=await page.evaluate(()=>document.querySelector('#wiki-scroll-root').getBoundingClientRect().bottom-[...document.querySelectorAll('.wiki-read-mobile-scope p')].at(-1).getBoundingClientRect().bottom);
  assert.ok(bottomGap>=80,`document needs a real bottom padding, got ${bottomGap}`);
  await capture(page,'document-bottom-padding');
  for(const [width,height] of [[1920,900],[1366,768],[375,812]]) {
    await page.setViewportSize({width,height});await page.goto(base+'/wiki?id=80',{waitUntil:'networkidle'});
    await page.locator('.faq-title').first().waitFor();
    assert.equal(await page.locator('.faq-title').count(),9);
    const pager=await page.locator('.faq-paging').boundingBox();
    results.push({faqViewport:width,pagerBottom:pager.y+pager.height,height});
    if(width>768)assert.ok(pager.y+pager.height<height,`FAQ pager outside initial viewport: ${width}`);
    await capture(page,`faq-nine-${width}`);
    await page.locator('.faq-page').filter({hasText:'2'}).click();
    assert.equal(await page.locator('.faq-title').count(),6);
  }
  const themes=[];
  for(const colorMode of ['light','dark']) {
    for(const [id,name,theme] of [[81,'헬스토니아','hell'],[82,'데저트 빌리지','desert'],[83,'프로스트 타운','frost'],[84,'피날리스','finalis']]) {
      await page.setViewportSize({width:1366,height:900});await page.goto(base+'/wiki?id='+id,{waitUntil:'networkidle'});
      if(await page.locator('html').getAttribute('data-theme')!==colorMode)await page.locator('.wiki-site-header button.theme').click();
      const detail=await (await page.request.get(base+'/api/npcs/'+(id-69))).json();assert.equal(detail.village_name,name);
      await page.getByText(name+' 안내자',{exact:true}).click();
      const modal=page.locator('.npc-detail-modal');await modal.waitFor();
      assert.equal(await modal.getAttribute('data-village-theme'),theme);
      const colors=await modal.evaluate(el=>({accent:getComputedStyle(el).getPropertyValue('--village-modal-border').trim(),label:getComputedStyle(el.querySelector('.village-field > b')).color,media:getComputedStyle(el.querySelector('.npc-modal-profile')).backgroundColor}));
      assert.equal(await modal.locator('.npc-modal-profile small').innerText(), name);
      assert.equal(await modal.locator('.village-dialogue').evaluate(el=>getComputedStyle(el).borderLeftWidth), '3px');
      themes.push({colorMode,theme,...colors});
      const labelBackgrounds=await modal.locator('.village-field > b').evaluateAll(items=>items.map(el=>getComputedStyle(el).backgroundImage));
      assert.equal(labelBackgrounds.length,4); assert.ok(labelBackgrounds.every(bg=>bg==='none'),'all quest capsule fronts use solid colors');
      await capture(page,`npc-${theme}-${colorMode}`);
      if(theme==='hell') { await page.setViewportSize({width:375,height:812}); await capture(page,`npc-hell-mobile-${colorMode}`); }
      await page.keyboard.press('Escape');await modal.waitFor({state:'detached'});
    }
    assert.equal(new Set(themes.filter(t=>t.colorMode===colorMode).map(t=>t.label)).size,4,'village colors must reach the rendered labels');
    assert.equal(new Set(themes.filter(t=>t.colorMode===colorMode).map(t=>t.media)).size,4,'village colors must reach the rendered backgrounds');
  }
  await page.setViewportSize({width:1366,height:900});
  if(await page.locator('html').getAttribute('data-theme')!=='light')await page.locator('.wiki-site-header button.theme').click();
  await page.goto(base+'/wiki?id=91',{waitUntil:'networkidle'});
  await page.locator('.head-card').first().click();
  const head=page.locator('.head-detail-modal');await head.waitFor();
  assert.equal(await head.getAttribute('data-village-theme'),'hell');
  const headAccent=await head.evaluate(el=>getComputedStyle(el).getPropertyValue('--village-modal-border').trim());
  assert.equal(headAccent,themes.find(t=>t.theme==='hell').accent);
  await capture(page,'head-hell-matching');await page.keyboard.press('Escape');
  if(await page.locator('html').getAttribute('data-theme')!=='dark')await page.locator('.wiki-site-header button.theme').click();
  for (const width of [320,375,768,1366]) {
    await page.setViewportSize({ width, height: 900 }); await page.goto(base + '/', { waitUntil: 'networkidle' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `home ${width}: overflow`);
    assert.equal(await page.getByRole('button', { name: '메뉴 열기', exact: true }).isVisible(), width > 768);
    await capture(page, `home-dark-${width}`);
  }
  }
  assert.deepEqual(errors, [], 'browser runtime errors');
  console.log(JSON.stringify({ passed: true, viewports: results.filter(result => 'width' in result).length, faqViewports: results.filter(result => 'faqViewport' in result).length, screenshots: output, errors }));
} finally {
  await writeFile(path.join(output, 'results.json'), JSON.stringify({ results, errors }, null, 2));
  await writeFile(path.join(output, 'servers.log'), logs.map(log => log.text).join('\n'));
  await browser?.close();
  children.forEach(child => child.kill('SIGTERM'));
}
