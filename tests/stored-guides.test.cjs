const {test} = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/load-ts.cjs').makeLoader({'@/wiki/lib/db': {}});
const {extractHeadings} = load('app/wiki/lib/extractHeadings.ts');
const {extractHeadings: editorHeadings} = load('app/components/editor/helpers/extractHeadings.ts');
const {buildDocumentSearchSections} = load('app/wiki/lib/documentSearchIndex.ts');
const block = (text, type='paragraph') => ({type,children:[{text}]});

test('saved tabs retain existing links and appear once in both outlines',()=>{
  const heading = block('마을', 'heading-two');
  const first = {type:'guide-tab',title:'마을',originalHeading:true,children:[heading, block('거래')]};
  const second = {type:'guide-tab',title:'보상',children:[block('아이템')]};
  const nodes = [{type:'guide-tabs',children:[first,second]}];
  const targets = new WeakMap();
  const links = extractHeadings(nodes,targets);
  assert.equal(targets.get(heading),'heading-마을--0');
  assert.equal(targets.get(second),'rd-tab-1');
  assert.deepEqual(Array.from(links,h=>h.text),['마을','보상']);
  assert.deepEqual(Array.from(editorHeadings(nodes),h=>h.text),['마을','보상']);
  assert.deepEqual(Array.from(buildDocumentSearchSections(nodes),s=>s.domId),['heading-마을--0','rd-tab-1']);
  first.children.shift();
  first.title = '상점';
  assert.equal(editorHeadings(nodes)[0].text,'상점');
  assert.equal(extractHeadings(nodes)[0].domId,'rd-tab-0');
  assert.equal(buildDocumentSearchSections(nodes)[0].headingText,'상점');
});

test('saved steps and comparisons use editable values in search',()=>{
  const comparison = {type:'guide-comparison',columns:2,children:[{text:''}],
    items:[{label:'입장권 2개',value:'광물'}]};
  const nodes = [{type:'guide-steps',children:[{type:'guide-step',title:'수량 선택',children:[comparison]}]}];
  const saved = JSON.parse(JSON.stringify(nodes));
  saved[0].children[0].children[0].items[0].label = '입장권 3개';
  assert.equal(buildDocumentSearchSections(saved)[0].plainText,'수량 선택 입장권 3개 광물');
});
