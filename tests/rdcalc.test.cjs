const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');
const root = path.join(__dirname, '../app/calc/_lib');
const calc = {};
new Function(
  'exports',
  ts.transpileModule(fs.readFileSync(path.join(root, 'engine.ts'), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS },
  }).outputText,
)(calc);
const mob = require('../app/calc/_lib/mob.json');
const weapons = require('../app/calc/_lib/weapon.json');
const boxes = require('../app/calc/_lib/box.json');

test('RDCalc stone roundtrip including two-digit and large top levels', () => {
  for (const n of [0, 1, 4, 69, 35840, 262144, 2621440, 3245678, 51234568, Number.MAX_SAFE_INTEGER])
    assert.equal(calc.price(calc.compact(n)), n);
  assert.equal(calc.price('7162'), 6144);
  assert.equal(calc.compact(11 * calc.unit(10)), '1011');
  assert.equal(calc.price('1011'), 11 * calc.unit(10));
  assert.equal(calc.compact(12 * calc.unit(10) + 3 * calc.unit(9) + 2), '10129312');
  assert.equal(calc.price('10129312'), 12 * calc.unit(10) + 3 * calc.unit(9) + 2);
  assert.equal(calc.compact(111 * calc.unit(10)), '10111/0');
  assert.equal(calc.price('10111/0'), 111 * calc.unit(10));
  assert.equal(calc.scrolls[1], '프레폴레의 안전 주문서');
  assert.equal(calc.price('10:129312'), 12 * 4 ** 9 + 3 * 4 ** 8 + 2);
  assert.equal(calc.price('71~7161'), null);
  assert.equal(calc.price(''), null);
  assert.equal(calc.fixed('7강 강화석'), 4096);
  assert.equal(calc.fixed('7강 강화석 주머니'), null);
});
test('RDCalc consumption, two success rolls and hunt floor rules', () => {
  const w = weapons.find((x) => x.name === '가디언');
  assert.deepEqual(w.stones, [0, 1, 3, 0, 1]);
  assert.equal(
    calc.compact(
      calc.price('7162') +
        w.stones.reduce((s, n, i) => s + n * calc.price(['71', '71', '7163', '7163', '71'][i]), 0),
    ),
    '8263',
  );
  assert.deepEqual(calc.barter(32, 96, 5), { recipe: 448, essence: 1493, attempt: 7465, expected: 24883 });
  assert.equal(calc.hunt(mob[0], 60, 1, 2).total, 450);
  for (const m of mob) assert.ok(calc.price(String(m.item)) && calc.price(String(m.rare)) !== null);
});
test('RDCalc retains active box rows and flags invalid probability, including missing valuations', () => {
  assert.equal(boxes.length, 17);
  assert.equal(boxes.flatMap((x) => x.rows).length, 164);
  assert.deepEqual(
    boxes.filter((e) => calc.problem(e, true)).map((e) => e.name),
    ['공허의 혼'],
  );
  assert.equal(calc.chanceTotal(boxes.find((e) => e.name === '공허의 혼')), 105.5);
  const e = boxes.find((e) => e.name === '황금 강화석 주머니');
  assert.equal(
    calc.estimate(
      e,
      e.rows.map((r) => calc.fixed(r.name)),
      true,
    ),
    1264,
  );
  assert.equal(calc.estimate({ rows: [{ min: 3, max: 3 }] }, [1024], false), 3072);
});
test('RDCalc isolated migration matches static backups and has no legacy records', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(fs.readFileSync(path.join(__dirname, '../docs/rdcalc/20261222_init.sql'), 'utf8'));
    assert.equal(weapons.length, 60);
    assert.equal(mob.length, 36);
    assert.deepEqual(
      (
        await db.query(
          'select id,name,grade,array[red,yellow,green,blue,purple] as stones from rdcalc.weapon order by id',
        )
      ).rows,
      weapons,
    );
    assert.deepEqual(
      (
        await db.query(
          'select id,name,area,stack,item,rare,pocket::float8 as pocket from rdcalc.mob order by id',
        )
      ).rows,
      mob,
    );
    assert.equal((await db.query('select * from rdcalc.catalog')).rows.length, 0);
  } finally {
    await db.close();
  }
});
test('RDCalc keeps original tier colors, boundaries and copyable digits', () => {
  assert.deepEqual(calc.segments(757760), [
    { level: 10, text: '102' },
    { level: 9, text: '93' },
    { level: 8, text: '82' },
    { level: 7, text: '71' },
  ]);
  assert.equal(calc.compact(757760), '102938271');
  assert.deepEqual(calc.palette, [
    '#5E2569',
    '#B746F8',
    '#F39C12',
    '#E74C3C',
    '#3498DB',
    '#1ABC9C',
    '#309C49',
    '#F1C40F',
    '#DDB89E',
    '#34495E',
  ]);
  for (const n of [0, 1, 6144, 757760, 4 ** 9 * 100, 4 ** 9 * 101 + 17]) {
    assert.equal(
      calc.price(
        calc
          .segments(n)
          .map((s) => s.text)
          .join(''),
      ),
      n,
    );
  }
});

test('Unreviewed package metadata can be edited without valuing empty contents', () => {
  const pending = { legacyId: 1, name: '패키지', rows: [], rp: 9900, period: '월간', equal: false };
  assert.ok(calc.problem(pending, false));
  assert.equal(calc.problem(pending, false, true), '');
  assert.ok(calc.problem(pending, true, true));
  assert.ok(calc.problem({ ...pending, rp: 0 }, false, true));
  assert.ok(calc.problem({ ...pending, rows: [{ min: 0, max: 1 }] }, false, true));
});

test('RDCalc keeps trade valuations separate from wiki bounds and explicit zero', () => {
  const ticket = { quote: '51~5142', valuation: null };
  assert.equal(calc.defaultPrice(ticket), '5142');
  assert.equal(calc.defaultPrice(ticket, true), '51');
  for (const valuation of ['51', '5141', '0']) {
    for (const box of [true, false])
      assert.equal(calc.defaultPrice({ ...ticket, valuation }, box), valuation);
  }
  assert.equal(calc.defaultPrice({ quote: null, valuation: null }), '');
  assert.equal(calc.defaultPrice({ quote: '72~71', valuation: null }), '');
  assert.equal(calc.defaultPrice(undefined), '');
  const reward = (box, id) => boxes.find((b) => b.name === box).rows.find((r) => r.itemId === id).name;
  assert.equal(reward('황금 낚싯대', 81), '최초의 정수 (거래 가능)');
  assert.equal(reward('데일리 접속 상자', 82), '최초의 정수 (거래 불가)');
  assert.equal(reward('무거운 원석', 1), '빨강 초월석 결정 (거래 불가)');
});
