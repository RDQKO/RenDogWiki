const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { makeLoader } = require('./helpers/load-ts.cjs');
const { getWeaponStatIcon, WeaponStatIcon } = makeLoader()(
  'app/components/wiki-render/weapon/WeaponStatIcon.tsx',
);

const renderIcon = label => renderToStaticMarkup(createElement(WeaponStatIcon, { label }));

test('weapon cards render decorative inline icons for all 54 published stat labels', () => {
  const labels = [
    '데미지', '데미지(우)', '데미지(좌)', '데미지(우클릭)', '데미지(영혼)',
    '데미지(공격탄)', '데미지(구속탄)', '데미지(저주탄)', '데미지(흡혈탄)', '데미지 증폭량',
    '공격력', '공격력 증가', '타수', '타수(영혼)', '범위', '사거리', '반동 패널티',
    '쿨타임', '쿨타임(우클릭)', '쿨타임(좌클릭)', '스킬 재사용 대기시간 감소',
    '시전 시간(우클릭)', '지속시간', '공중속박', '신속', '점프강화', '플라이 속도',
    '체력', '체력 증가', '체력 소모', '회복', '회복량', '회복구슬', '흡혈량',
    '재생', '저항', '받는 피해', '내구도', '인챈트',
    '강화비용', '강화 비용', '구매 비용', '강화 가능 횟수', '강화 성공 확률',
    '미끼', '필요 낚싯대', '위치', '지역', '드랍 보스', '드랍 몬스터',
    '보상', '전리품', '레어 전리품', '확률 전리품',
  ];
  for (const label of labels) {
    assert.ok(getWeaponStatIcon(label), label);
    assert.match(renderIcon(label), /<svg\b[^>]*aria-hidden="true"/, label);
  }
});

test('weapon icons accept label variants and distinguish different timer effects', () => {
  for (const [label, ...variants] of [
    ['데미지', '데미지(구속탄)', '데미지(우클릭)'],
    ['쿨타임', '쿨타임(우클릭)', '쿨타임(좌클릭)', '재사용 대기시간'],
    ['타수', '타수(영혼)'],
    ['강화 비용', '강화비용', '  강화  비용  '],
  ]) {
    for (const variant of variants) {
      assert.equal(getWeaponStatIcon(variant), getWeaponStatIcon(label), variant);
    }
  }
  assert.notEqual(getWeaponStatIcon('쿨타임'), getWeaponStatIcon('지속시간'));
  assert.notEqual(getWeaponStatIcon('쿨타임'), getWeaponStatIcon('스킬 재사용 대기시간 감소'));
});

test('blank, custom and already illustrated labels do not receive an extra icon', () => {
  for (const label of ['', ' ', '정보 7', '사용자 정의', '⏱ 쿨타임', '❤️ 체력']) {
    assert.equal(getWeaponStatIcon(label), null, label);
    assert.equal(renderIcon(label), '', label);
  }
});
