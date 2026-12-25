import React from 'react';

// Legacy fields such as "damage" are editable slots, not reliable stat IDs.
// Resolve the displayed label in both the editor and reader. Nothing is saved to Slate.
const paths = {
  sword: 'M3 21L9 15M4 13L11 20M8 14L17 3H21V7L10 16',
  clock: 'M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12ZM12 7V12L15 14',
  cooldownDown: 'M20 10A8 8 0 1 0 12 20M12 7V12L14 13M19 13V21M16 18L19 21L22 18',
  target: 'M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12ZM12 2V7M12 17V22M2 12H7M17 12H22',
  distance: 'M3 5V19M21 5V19M6 12H18M9 9L6 12L9 15M15 9L18 12L15 15',
  hourglass: 'M5 3H19M5 21H19M7 3Q6 9 12 12Q18 9 17 3M7 21Q6 15 12 12Q18 15 17 21',
  cast: 'M3 14A9 9 0 0 1 21 14M12 14L17 8M6 18H18M9 21H15',
  bolt: 'M13 2L4 14H10L9 22L20 9H14Z',
  boost: 'M4 17L10 11L14 15L21 6M14 6H21V13M4 6V12M1 9H7',
  recoil: 'M21 7H6M10 3L6 7L10 11M20 17H3M7 13L3 17L7 21',
  heart: 'M12 21L4 13C-2 6 7 0 12 7C17 0 26 6 20 13Z',
  heartUp: 'M12 21L4 13C-2 6 7 0 12 7C17 0 26 6 20 13ZM9 12H15M12 9V15',
  heartDown: 'M12 21L4 13C-2 6 7 0 12 7C17 0 26 6 20 13ZM9 12H15',
  heal: 'M9 3H15V9H21V15H15V21H9V15H3V9H9Z',
  drain: 'M12 2C10 6 5 10 5 14A7 7 0 0 0 19 14C19 10 14 6 12 2ZM9 14H15M12 11V17',
  orb: 'M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12ZM9 12H15M12 9V15M5 5H2M4 3V7',
  regen: 'M20 9A8 8 0 1 0 19 17M21 4V10H15M9 12H15M12 9V15',
  shield: 'M12 2L20 5V11Q20 17 12 22Q4 17 4 11V5ZM8 11L11 14L16 9',
  damageTaken: 'M12 2L20 5V11Q20 17 12 22Q4 17 4 11V5ZM12 7V12M12 15V15.3',
  speed: 'M3 6L9 12L3 18M10 6L16 12L10 18M17 6L22 12L17 18',
  jump: 'M4 21H20M12 17V4M6 10L12 4L18 10',
  wing: 'M3 20L8 15M7 16C3 4 15 6 21 2L19 10L12 12H17L13 17L7 16Z',
  root: 'M10 13A4 4 0 0 1 10 7L14 3A4.3 4.3 0 0 1 21 9L17 13M14 11A4 4 0 0 1 14 17L10 21A4.3 4.3 0 0 1 3 15L7 11M8 16L16 8',
  pin: 'M12 22Q4 14 4 10A8 8 0 1 1 20 10Q20 14 12 22ZM15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10Z',
  map: 'M3 6L9 3L15 6L21 3V18L15 21L9 18L3 21ZM9 3V18M15 6V21',
  gear: 'M3 19L13 9L16 12L6 22ZM9 6L14 1L22 9L17 14Z',
  enchant: 'M3 6L12 9L21 6V19L12 22L3 19ZM12 9V22M10 4H14M12 2V6',
  cost: 'M19 13A8 8 0 1 1 3 13A8 8 0 1 1 19 13ZM11 9L14 13L11 17L8 13ZM19 2V7M16.5 4.5H21.5',
  upgrade: 'M12 3L21 11H16V20H8V11H3Z',
  chance: 'M5 19L19 5M9 7A2.8 2.8 0 1 1 3.4 7A2.8 2.8 0 1 1 9 7ZM20 17A2.8 2.8 0 1 1 14.4 17A2.8 2.8 0 1 1 20 17Z',
  rod: 'M4 21L19 3V14A3 3 0 0 1 13 14V12L15 14M3 17L7 21',
  bait: 'M3 7Q11 15 16 7Q11 -1 3 7ZM16 7L21 4V10ZM7 7H7.3M12 12V17A4 4 0 0 1 4 17V15L6 17',
  boss: 'M4 16L2 6L8 10L12 3L16 10L22 6L20 16ZM5 20H19',
  monster: 'M4 10L2 4L8 7H16L22 4L20 10V18L16 21H8L4 18ZM8 12L10 13M16 12L14 13M10 17H14',
  gift: 'M3 8H21V12H3ZM5 12V21H19V12M12 8V21C12 8 4 8 5 4Q8 0 12 8Q16 0 19 4Q20 8 12 8',
  chest: 'M3 11V8Q3 4 7 4H17Q21 4 21 8V20H3ZM3 11H10M14 11H21M10 9H14V14H10Z',
  gem: 'M2 9L7 4H17L22 9L12 21ZM2 9H22M8 9L12 4L16 9L12 21Z',
} as const;

type StatIcon = keyof typeof paths;

const aliases: Record<StatIcon, string[]> = {
  sword: ['데미지', '대미지', '피해량', '공격력', '피해', '기본공격력', '추가데미지', '추가대미지'],
  clock: ['쿨타임', '쿨다운', '재사용대기시간', '스킬재사용대기시간', '재사용시간'],
  cooldownDown: ['쿨타임감소', '재사용대기시간감소', '스킬재사용대기시간감소', '스킬쿨타임감소'],
  target: ['범위', '공격범위', '효과범위', '반경'],
  distance: ['사거리', '거리', '이동거리'],
  hourglass: ['지속시간', '유지시간', '효과지속시간'],
  cast: ['시전시간', '시전속도', '충전시간', '캐스팅시간'],
  bolt: ['타수', '타격횟수', '공격횟수', '타격수'],
  boost: ['데미지증폭량', '대미지증폭량', '데미지증가', '대미지증가', '공격력증가'],
  recoil: ['반동패널티', '반동페널티', '반동'],
  heart: ['체력', '최대체력', '생명력', 'hp'],
  heartUp: ['체력증가', '최대체력증가'],
  heartDown: ['체력소모', '소모체력'],
  heal: ['회복', '회복량', '체력회복', '체력회복량'],
  drain: ['흡혈', '흡혈량', '흡혈률'],
  orb: ['회복구슬'],
  regen: ['재생', '체력재생'],
  shield: ['저항', '방어', '방어력', '피해감소', '피해감소율'],
  damageTaken: ['받는피해', '받는데미지', '받는대미지'],
  speed: ['신속', '속도', '이동속도', '공격속도', '이속', '공속'],
  jump: ['점프강화', '점프력'],
  wing: ['플라이속도', '비행속도'],
  root: ['공중속박', '속박', '속박시간'],
  pin: ['위치', '좌표', '출현위치'],
  map: ['지역', '출현지역'],
  gear: ['내구도'],
  enchant: ['인챈트', '마법부여'],
  cost: ['강화비용', '구매비용', '비용', '가격', '구매가격'],
  upgrade: ['강화가능횟수', '강화횟수', '강화단계'],
  chance: ['강화성공확률', '강화확률', '성공확률', '확률'],
  rod: ['필요낚싯대', '필요낚시대', '낚싯대'],
  bait: ['미끼', '필요미끼'],
  boss: ['드랍보스', '드롭보스'],
  monster: ['드랍몬스터', '드롭몬스터'],
  gift: ['보상', '획득보상'],
  chest: ['전리품', '드랍아이템', '드롭아이템'],
  gem: ['레어전리품', '확률전리품', '희귀전리품'],
};

const byLabel = new Map<string, StatIcon>();
for (const icon of Object.keys(aliases) as StatIcon[]) {
  for (const name of aliases[icon]) byLabel.set(name, icon);
}

export function getWeaponStatIcon(label: string): StatIcon | null {
  // Match the whole name, allowing qualifiers like 데미지(구속탄) and 쿨타임 (우클릭).
  const name = String(label ?? '').normalize('NFKC').toLowerCase()
    .replace(/\s+/g, '').replace(/(?:\([^()]*\))+$/, '');
  return byLabel.get(name) ?? null;
}

export function WeaponStatIcon({ label }: { label: string }) {
  const icon = getWeaponStatIcon(label);
  if (!icon) return null;
  return (
    <svg className="weapon-stat-icon" width="16" height="16" viewBox="0 0 24 24"
      aria-hidden="true" focusable="false" fill="none" stroke="currentColor"
      strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[icon]} />
    </svg>
  );
}
