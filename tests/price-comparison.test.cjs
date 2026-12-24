const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');
const dom = new JSDOM('<div id="root"></div>', { url: 'https://wiki.test/' });
const { window } = dom;
const { document } = window;
Object.assign(global, { window, document, IS_REACT_ACT_ENVIRONMENT: true });
const phone = Object.assign(new window.EventTarget(), { matches: true });
window.matchMedia = () => phone;
const React = require('react');
const { act } = require('react-dom/test-utils');
const { createRoot } = require('react-dom/client');
const h = React.createElement;
const load = makeLoader({ '@/components/common/SmartImage': () => null }, { window, document });
const { mergePriceRows } = load('app/components/wiki-render/price-table/priceGroups.ts');
const { default: Price, isPriceCatalogue } = load('app/wiki/lib/read/PriceTableReadAdapter.tsx');
const p = text => ({ type: 'paragraph', children: [{ text }] });
const card = name => ({ type:'price-table-card', items:[{name,mode:'epic',prices:['42~51','53~61','6152','62','71','72']}], children:[{text:''}] });

test('old consecutive price rows merge only across empty text and do not mutate the original document', () => {
  const original = [card('가디언'),p(''),card('리스크'),p('설명'),card('비숍')];
  const merged = mergePriceRows(original);
  assert.equal(merged.length,3);
  assert.equal(merged[0].items.length,2);
  assert.equal(original[0].items.length,1);
  assert.equal(merged[1].children[0].text,'설명');
  assert.equal(isPriceCatalogue(merged),false);
  assert.equal(isPriceCatalogue(merged.slice(0,1)),true);
  assert.equal(mergePriceRows([card('가디언'),{ type:'paragraph',children:[{type:'inline-image',children:[{text:''}]}] },card('비숍')]).length,3);
});

test('mobile always shows both rows without a picker, desktop remembers its stage after resizing', async () => {
  const root = createRoot(document.getElementById('root'));
  const node = mergePriceRows([card('가디언'),card('리스크')])[0];
  const click = label => act(async () => [...document.querySelectorAll('button')].find(el => el.textContent === label).click());
  const resize = mobile => act(async () => {
    phone.matches = mobile;
    phone.dispatchEvent(new window.Event('change'));
  });
  const expectMobile = () => {
    assert.equal(document.querySelector('section').dataset.layout,'split');
    assert.equal(document.querySelector('[aria-label="시세 표시 방식"]'),null);
    assert.equal(document.querySelector('[aria-label="각성 단계"]'),null);
    assert.deepEqual([...document.querySelectorAll('tbody tr:first-child td small')].map(el=>el.textContent),
      ['봉인','1각','2각','3각','4각','MAX']);
  };
  try {
    await act(async () => root.render(h(Price,{node})));
    expectMobile();
    await resize(false);
    assert.equal(document.querySelector('section').dataset.layout,'all');
    await click('단계별');
    assert.equal(document.querySelector('td').textContent,'72');
    await click('3각');
    assert.equal(document.querySelector('td').textContent,'62');
    await resize(true);
    expectMobile();
    await resize(false);
    assert.equal(document.querySelector('td').textContent,'62');
    await click('전체 비교');
    assert.equal(document.querySelector('td').textContent,'42~51');
    await resize(true);
    assert.equal(document.querySelector('td').textContent,'봉인42~51');
    assert.ok(document.querySelector('td span[style*="color"]'));
    let copied = '';
    window.navigator.clipboard = { writeText: async text => { copied = text; } };
    await act(async () => document.querySelector('td button[title="시세 복사"]').click());
    assert.equal(copied, '42~51');
    const input = document.querySelector('input');
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,'가 디언');
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
    });
    assert.equal(document.querySelectorAll('tbody tr').length,1);
    assert.equal(document.querySelector('tbody th').textContent,'가디언');
  } finally {
    await act(async () => root.unmount());
    phone.matches = true;
  }
});

test('mobile keeps single-price and tradability tables in a single row without hiding columns', async () => {
  const root = createRoot(document.getElementById('root'));
  const node = {items:[{name:'강화석', prices:['41']},{name:'가디언',mode:'transcend epic',prices:['91','82']}]};
  try {
    await act(async () => root.render(h(Price,{node})));
    assert.deepEqual([...document.querySelectorAll('section')].map(el=>el.dataset.layout),['all','all']);
    assert.deepEqual([...document.querySelectorAll('tbody td')].map(el=>el.textContent),['41','91','82']);
    assert.equal(document.querySelector('[aria-label="시세 표시 방식"]'),null);
  } finally {
    await act(async () => root.unmount());
  }
});
after(() => window.close());

test('the hub resolves old and current wiki URLs, fetches only the chosen category and preserves the original links', async () => {
  const requested = [];
  const hubLoad = makeLoader({ '@/components/common/SmartImage': () => null }, {
    window, document,
    fetch: async url => {
      requested.push(url);
      return Response.json({id:196, content:[card('가디언'),p(''),card('리스크')]});
    },
  });
  const { rememberWikiDocuments } = hubLoad('app/wiki/lib/wikiDocumentLinks.ts');
  rememberWikiDocuments([{id:196, path:38, title:'특수무기'}, {id:198,path:38,title:'재화'}]);
  const Hub = hubLoad('app/wiki/lib/read/PriceHub.tsx').default;
  const links = ['/wiki?path=38&title=특수무기','/wiki?id=198','https://other.test/wiki?id=198']
    .map(url => ({ type:'link-block', url, children:[{ text:'' }] }));
  const root = createRoot(document.getElementById('root'));
  const click = label => act(async () => [...document.querySelectorAll('button')].find(el => el.textContent === label).click());
  try {
    await act(async () => root.render(h(Hub,{nodes:links},'바로가기')));
    assert.equal(requested.length,0);
    await click('특수무기');
    assert.deepEqual(requested,['/api/documents?id=196']);
    assert.equal(document.querySelectorAll('tbody tr').length,2);
    await click('문서 목록');
    assert.ok(document.body.textContent.includes('바로가기'));
    assert.equal(document.querySelector('table'),null);
  } finally {
    await act(async () => root.unmount());
  }
});

test('integrated price search is opt-in, limited to two concurrent requests, and retries only failed documents', async () => {
  const requested = [];
  let active = 0;
  let concurrent = 0;
  const hubLoad = makeLoader({ '@/components/common/SmartImage': () => null }, {
    window, document,
    fetch: async url => {
      const id = Number(url.split('=')[1]);
      requested.push(id);
      active++;
      concurrent = Math.max(concurrent, active);
      await new Promise(resolve => setTimeout(resolve, 1));
      active--;
      if (id === 201) return Response.json({ id, content:[p('changed')] });
      return Response.json({ id, content:[{ ...p('에픽'), type:'heading-one' },card('가디언'),p(''),card('리스크')] });
    },
  });
  const { rememberWikiDocuments } = hubLoad('app/wiki/lib/wikiDocumentLinks.ts');
  const docs = [196,198,199,201].map(id => ({ id, title:'시세표'+id, path:'38' }));
  rememberWikiDocuments(docs);
  const Hub = hubLoad('app/wiki/lib/read/PriceHub.tsx').default;
  const links = docs.map(({id}) => ({type:'link-block',url:'/wiki?id='+id,children:[{text:''}]}));
  const root = createRoot(document.getElementById('root'));
  const click = label => act(async () => [...document.querySelectorAll('button')].find(el => el.textContent === label).click());
  const search = async () => {
    await click('검색');
    for (let i = 0; i < 50 && active > 0; i++) {
      await act(async () => new Promise(resolve => setTimeout(resolve, 10)));
    }
  };
  try {
    await act(async () => root.render(h(Hub,{nodes:links},'바로가기')));
    await click('전체 검색');
    const input = document.querySelector('input');
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,'가디언');
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
    });
    assert.equal(requested.length,0);
    await search();
    assert.equal(concurrent,2);
    assert.equal(document.querySelectorAll('tbody tr').length,3);
    assert.equal(document.querySelector('h3').textContent,'에픽');
    assert.ok(document.body.textContent.includes('시세표201 원문 보기'));
    assert.ok(!document.body.textContent.includes('리스크'));
    await search();
    assert.deepEqual(requested,[196,198,199,201,201]);
  } finally {
    await act(async () => root.unmount());
  }
});
