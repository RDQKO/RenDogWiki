const {test} = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/load-ts.cjs').makeLoader();
const {presentDocument} = load('app/wiki/lib/presentDocument.ts');
const {extractHeadings} = load('app/wiki/lib/extractHeadings.ts');
const block = (text, type='paragraph') => ({type,children:[{text}]});
const chapter = text => block(text,'heading-one');

test('ticket comparison follows author data and never rewrites the source',()=>{
  const nodes = [chapter('채광')];
  for (let i=1;i<=5;i++) nodes.push(block(i+'. 단계 '+i),block('안내'+i));
  const line = block('1개 : 소형 광물 / 4개 : 중형 광물 / 16개 : 대형 광물 / 65개 : 특대형 광물');
  nodes.splice(7,0,line);
  const snapshot = JSON.stringify(nodes);
  const shown = presentDocument(267,nodes);
  const steps = shown[1].children;
  assert.equal(steps.length,5);
  assert.equal(steps[1].children[1].type,'guide-comparison');
  assert.equal(steps[1].children[1].items[3].label,'입장권 65개');
  assert.equal(steps[1].children[1].items[3].value,'특대형 광물');
  assert.equal(JSON.stringify(nodes),snapshot);
  assert.equal(presentDocument(267,shown),shown);
  assert.equal(presentDocument(123,nodes),nodes);
  line.children[0].text+=' (변경됨)';
  assert.ok(presentDocument(267,nodes)[1].children[2].children.includes(line));
  nodes.pop();
  assert.equal(JSON.stringify(presentDocument(267,nodes)),JSON.stringify(nodes));
});

test('original tab headings and repeated headings resolve to stable document links',()=>{
  const table = () => ({type:'table',children:[]});
  const nodes = [chapter('도감 목록 및 보상'),block('1페이지','heading-two'),table(),
    block('2페이지','heading-two'),table(),chapter('도감 목록 및 보상')];
  const shown = presentDocument(207,nodes);
  assert.equal(shown[1].type,'guide-tabs');
  const targets = new WeakMap();
  assert.deepEqual(extractHeadings(shown,targets),extractHeadings(nodes));
  assert.equal(targets.get(nodes[3]),'heading-2페이지--0');
  assert.equal(targets.get(nodes[5]),'heading-도감-목록-및-보상--1');
  assert.equal(targets.get(shown[1].children[1]),'rd-tab-1');
  nodes[3]=block('새로운 설명','heading-two');
  assert.equal(JSON.stringify(presentDocument(207,nodes)),JSON.stringify(nodes));
});
