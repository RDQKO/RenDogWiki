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
// Draw only the left half of paired ornaments. The middle stays clear for the sprite.
function mirrored(half: React.ReactElement) {
  return <>{half}<g transform="translate(260 0) scale(-1 1)">{half}</g></>;
}

function gleam(x: number, y: number, size: number) {
  return <path transform={`translate(${x} ${y}) scale(${size})`}
    d="M0 -9L1.6 -2L7 0L1.6 2L0 9L-1.6 2L-7 0L-1.6 -2Z" fill="currentColor" stroke="none" />;
}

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
  legendary: <g stroke="#ffac76" strokeLinecap="round">
    <path d="M163 28A54 54 0 1 0 182 87A51 51 0 1 1 163 28Z"
      fill="#ff793f" fillOpacity=".42" strokeWidth=".8" />
    <path d="M73 91A60 60 0 0 1 127 12M153 128A60 60 0 0 0 188 56" opacity=".55" />
    <path d="M49 92l-8 10M63 109l-4 5M203 56l9 -11M196 37l4 -5" strokeWidth="1.5" />
  </g>,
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
  'transcend-epic': <g transform="rotate(-18 130 72)">
    <path d="M28 72C28 12 201 24 202 72S92 108 92 72" />
    <path d="M232 72C232 132 59 120 58 72S168 36 168 72" />
    <ellipse cx="130" cy="72" rx="106" ry="35" strokeDasharray="1 6" strokeLinecap="round" opacity=".8" />
    {gleam(28, 72, 1.1)}{gleam(232, 72, 1.1)}{gleam(72, 32, .55)}{gleam(188, 112, .55)}
  </g>,
  'transcend-unique': <g stroke="#9aeaff">
    {repeat(6, i => <g key={i} transform={`rotate(${60*i} 130 72)`}>
      <path d="M106 28L130 14L154 28M130 15V40M121 27L130 34L139 27" opacity=".78" />
      <path d="M130 6L134 13L130 20L126 13Z" fill="currentColor" fillOpacity=".5" />
    </g>)}
    {mirrored(<g strokeWidth=".8">{prism(53, 72, 0, .83)}{prism(34, 72, 0, .34)}</g>)}
  </g>,
  'transcend-legend': <g stroke="#ffb475" strokeWidth=".95">
    {mirrored(<g>
      <path d="M110 110C49 97 39 56 29 21C52 51 82 41 100 76C86 63 65 60 57 57Q73 89 110 110Z"
        fill="#ff733b" fillOpacity=".28" />
      <path d="M95 111Q55 106 32 68Q54 90 75 92M92 117Q67 117 53 104" />
      <path d="M61 46Q39 26 53 10Q54 27 61 46Z" fill="#ff995a" fillOpacity=".66" stroke="none" />
    </g>)}
    <path d="M105 118L130 132L155 118" />
    {gleam(130, 130, .95)}
  </g>,
  'transcend-divine': <g stroke="#d8f4a1">
    {mirrored(<g>
      <path d="M127 129Q46 115 62 28" />
      {repeat(5, i => <g key={i} transform={`rotate(${-15*i} 146 44)`}>
        <path d="M61 48Q43 42 42 22Q60 33 61 48Z" fill="#92eab0" fillOpacity=".32" />
        <path d="M62 50Q63 35 79 29Q77 43 62 50Z" fill="#deffac" fillOpacity=".24" />
      </g>)}
    </g>)}
    <g color="#fef4b6">{gleam(130, 15, 1.2)}{gleam(104, 21, .52)}{gleam(156, 21, .52)}</g>
  </g>,
  'transcend-superior': <g stroke="#ffe292">
    <path d="M44 34L92 55L130 12L168 55L216 34L186 105H74Z"
      fill="#f5af3a" fillOpacity=".12" strokeWidth="1.4" />
    <path d="M44 34L82 92L92 55M216 34L178 92L168 55M77 113H183M96 121H164" opacity=".8" />
    {gleam(44, 34, .96)}{gleam(216, 34, .96)}{gleam(130, 13, 1.15)}
    {mirrored(<g opacity=".75"><path d="M56 84L31 72M63 99L43 95M73 117L57 121" /></g>)}
  </g>,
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
