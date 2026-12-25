import React from 'react';
import type { WeaponType } from './weaponMeta';

type Theme = Exclude<WeaponType, 'miniBoss'>;

// Each palette follows the same order: highlights, body, light source and shadow.
const colors: Record<Theme, [string, string, string, string]> = {
  epic: ['#cda2ff', '#33175f', '#7941c8', '#180b2c'],
  unique: ['#82e8ff', '#07435f', '#067da9', '#051f30'],
  legendary: ['#ffadb1', '#741426', '#bb3549', '#240611'],
  divine: ['#beff9c', '#0d533c', '#228144', '#04271e'],
  superior: ['#ffe58e', '#634014', '#925c13', '#2a1603'],
  class: ['#c4cfff', '#203375', '#4255ae', '#0e1639'],
  spirit: ['#91f9ef', '#05443f', '#087a70', '#04241f'],
  rune: ['#cec9ff', '#392074', '#6b4fba', '#171038'],
  'fishing-rod': ['#8aeaff', '#09365d', '#097eac', '#041c35'],
  hidden: ['#63ffe1', '#093932', '#186857', '#031b1f'],
  limited: ['#ffd293', '#773a10', '#a34b19', '#2e1208'],
  block: ['#c6f29a', '#26581e', '#498430', '#0d260a'],
  ancient: ['#ece1d4', '#554329', '#896e4e', '#1d1712'],
  boss: ['#ffabff', '#550d6b', '#992bb1', '#220c31'],
  'mini-boss': ['#ffad9c', '#781010', '#b73420', '#2b0808'],
  monster: ['#98ffac', '#0d5522', '#168946', '#052112'],
  armor: ['#cbe4ff', '#34465a', '#56738d', '#121e2c'],
  weapon: ['#ffc6a6', '#52251d', '#ab5022', '#241310'],
  'transcend-epic': ['#ead6ff', '#4c1d72', '#9453d3', '#1d0b32'],
  'transcend-unique': ['#cffafe', '#096786', '#0089b4', '#022031'],
  'transcend-legend': ['#ffe4e6', '#7b1422', '#c23950', '#330812'],
  'transcend-divine': ['#ecfccb', '#12622d', '#238349', '#082b1d'],
  'transcend-superior': ['#fff6d1', '#8a5311', '#9f701e', '#291903'],
};

export function getWeaponTheme(type: string) {
  const key = type === 'miniBoss' ? 'mini-boss'
    : Object.prototype.hasOwnProperty.call(colors, type) ? type as Theme : 'weapon';
  const [tone, deep, main, night] = colors[key];
  const style: React.CSSProperties & Record<`--weapon-${string}`, string> = {
    '--weapon-tone': tone,
    '--weapon-deep': deep,
    '--weapon-main': main,
    '--weapon-night': night,
  };
  return { key, tone, style };
}

function repeat(count: number, render: (i: number) => React.ReactElement) {
  return Array.from({ length: count }, (_, i) => render(i));
}

function rays(count: number, start: number, length: number) {
  return repeat(count, i => (
    <path key={i} transform={`rotate(${i * 360 / count} 130 72)`}
      d={`M130 ${72 - start}v-${i % 3 ? length * 0.45 : length}`} />
  ));
}

function prism(x: number, y: number, tilt: number, scale: number) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${scale})`}>
      <path d="M0 -34L12 0L0 34L-12 0Z" fill="currentColor" fillOpacity=".12" />
      <path d="M0 -34V34M-12 0L0 7L12 0M-12 0L0 -7L12 0" />
      <path d="M0 -34L12 0L0 7Z" fill="currentColor" fillOpacity=".6" />
    </g>
  );
}

const sun = <><circle cx="130" cy="72" r="53" /><circle cx="130" cy="72" r="60" /></>;
const shine = <path d="M130 3L139 62L253 72L139 82L130 141L121 82L7 72L121 62Z" fill="currentColor" fillOpacity=".24" />;
const shield = <path d="M130 4L188 26V75Q183 109 130 138Q77 109 72 75V26Z" fill="currentColor" fillOpacity=".1" />;
const transcend = (
  <g stroke="#fff">
    {shine}{rays(36, 55, 57)}
    {prism(34, 68, -12, 1)}{prism(60, 68, -12, 1.8)}
    {prism(197, 68, 12, 1.8)}{prism(228, 68, 12, 1)}
  </g>
);
const motifs: Record<Theme, React.ReactNode> = {
  epic: <>
    <ellipse cx="130" cy="72" rx="100" ry="31" transform="rotate(-22 130 72)" />
    <ellipse cx="130" cy="72" rx="94" ry="29" transform="rotate(-22 130 72)" />
    <circle cx="221" cy="37" r="3" fill="white" /><circle cx="43" cy="96" r="6" fill="currentColor" fillOpacity=".4" />
    <ellipse cx="130" cy="72" rx="82" ry="35" transform="rotate(32 130 72)" />
  </>,
  unique: <>
    {prism(55, 65, -23, 1.02)}{prism(81, 101, -39, .78)}{prism(191, 48, 28, .69)}
    {prism(207, 89, 39, 1.15)}{prism(27, 110, -21, .3)}{prism(224, 29, 19, .42)}
  </>,
  legendary: repeat(15, i => (
    <path key={i} d={`M${14 + 16*i} 140q-12 -31 18 -55q-8 18 0 20l14 -54q-26 28 -30 59Z`}
      transform={`translate(0 ${Math.round(Math.cos(i*23)*35)})`} strokeWidth=".3" fill="currentColor" fillOpacity=".34" />
  )),
  divine: <>
    <g stroke="#ffe299">{sun}{rays(34, 62, 21)}<ellipse cx="130" cy="28" rx="85" ry="12" /></g>
    {repeat(3, i => <path key={i} transform={`translate(0 ${i*11})`} d="M100 92Q50 90 27 26Q35 48 105 65M160 92Q210 90 233 26Q225 48 155 65" />)}
  </>,
  superior: <>{sun}{shine}{rays(60, 53, 42)}</>,
  class: <>
    {shield}
    {repeat(3, i => <path key={i} strokeWidth="3" transform={`translate(0 ${i*16})`} d="M30 40L80 67L130 44L180 67L230 40" />)}
  </>,
  spirit: repeat(6, i => <path key={i} d={`M${15 + i*42} 142c44 -40 -36 -66 10 -133c-22 34 56 79 -10 133Z`}
    transform={`translate(0 ${i%2*29})`} fill="currentColor" strokeWidth=".3" fillOpacity=".28" />),
  rune: <>
    {sun}<path d="M130 13L181 101H79ZM130 131L181 43H79Z" />{rays(18, 53, 7)}
    {repeat(6, i => <circle key={i} cx="130" cy="12" r="5" transform={`rotate(${i*60} 130 72)`} />)}
  </>,
  'fishing-rod': <>
    {repeat(5, i => <ellipse key={i} cx="130" cy="103" rx={23 + i*25} ry={5 + i*6} />)}
    {repeat(14, i => <circle key={i} cx={18 + i*17} cy={16 + (i*47)%70} r={2 + i%4} />)}
  </>,
  hidden: repeat(8, i => <path key={i} transform={`translate(0 ${i*10})`} d="M-10 39C82 -49 174 105 273 8" strokeWidth={i%2 ? 6 : 1} opacity=".45" />),
  limited: <>
    {repeat(8, i => <path key={i} d={`M${i*35 - 100} 160l128 -91l8 4Z`} fill="currentColor" fillOpacity=".28" transform={`translate(0 ${i%3*-22})`} />)}
    <ellipse cx="130" cy="72" rx="100" ry="23" transform="rotate(-30 130 72)" />
  </>,
  block: repeat(18, i => <rect key={i} x={12 + (i%6)*40} y={19 + Math.floor(i/6)*40} width="34" height="34" fill="currentColor" fillOpacity={i%4 === 0 ? .2 : .035} />),
  ancient: <>{sun}{rays(48, 42, 11)}<circle cx="130" cy="72" r="81" strokeWidth="8" strokeDasharray="2 10" /></>,
  boss: <>{sun}<path d="M103 118Q9 78 32 11Q55 72 96 34M157 118Q251 78 228 11Q205 72 164 34" fill="currentColor" fillOpacity=".18" /></>,
  'mini-boss': repeat(3, i => <path key={i} d="M62 18Q39 87 110 132M198 18Q221 87 150 132" strokeWidth="3" transform={`translate(${i*11-11} 0)`} />),
  monster: repeat(20, i => <circle key={i} cx={12 + i*47%239} cy={13 + i*31%115} r={2 + i%6} fill="currentColor" fillOpacity=".18" />),
  armor: <>{shield}<path d="M11 47L67 24V98L11 66ZM249 47L193 24V98L249 66Z" /></>,
  weapon: <>{rays(28, 50, 36)}<path d="M50 18L210 126M210 18L50 126" strokeWidth="3" /></>,
  'transcend-epic': transcend,
  'transcend-unique': transcend,
  'transcend-legend': transcend,
  'transcend-divine': transcend,
  'transcend-superior': transcend,
};

// Reuse the same SVG and animate groups, not every sparkle separately.
const stars = repeat(4, group => (
  <g key={group} style={{ animationDelay: `-${group * .93}s` }}>
    {repeat(6, index => {
      const i = index * 4 + group;
      const x = 8 + i * 43 % 245;
      const y = 8 + i * 29 % 132;
      return index % 3 === 0
        ? <path key={i} transform={`translate(${x} ${y})`} fill="#fff" d="M0 -4L1 -1L4 0L1 1L0 4L-1 1L-4 0L-1 -1Z" />
        : <circle key={i} cx={x} cy={y} r={.65 + i%3*.35} opacity={.24 + i%6*.13} />;
    })}
  </g>
));

export function WeaponAura({ theme }: { theme: Theme }) {
  return (
    <svg className="weapon-card__aura" aria-hidden="true" viewBox="0 0 260 144" fill="currentColor">
      <g className="weapon-card__motif" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round">
        {motifs[theme]}
      </g>
      <g className="weapon-card__stars">{stars}</g>
    </svg>
  );
}
