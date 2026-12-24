const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tocBranches } = require('./helpers/load-ts.cjs').makeLoader()('app/components/wiki/tocBranches.ts');
const shape = levels => Array.from(tocBranches(levels.map(level=>({level}))), b=>[b.through,b.parent]);

test('daily quests share a continuous line behind the nested quest lists',()=>{
  assert.deepEqual(shape([1,2,3,2,3,2,3,1]),[
    [false,false], [true,false], [false,true], [true,false],
    [false,true], [false,false], [false,false], [false,false]
  ]);
});
test('the last sibling ends its branch, regardless of remaining children or chapters',()=>{
  assert.deepEqual(shape([2,3,3,1,2]),[
    [false,false], [true,false], [false,false], [false,false], [false,false]
  ]);
  assert.deepEqual(shape([]),[]);
});
