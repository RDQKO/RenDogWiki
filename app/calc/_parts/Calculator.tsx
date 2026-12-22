'use client';
import { useState } from 'react';
import type { tools } from '../_lib/tools';

import {
  barter,
  Prices,
  defaultPrice,
  hunt,
  unit,
  integer,
  colors,
  scrolls,
  levels,
  price,
  requirements,
  type Weapon,
  type Mob,
  type Catalog,
} from '../_lib/engine';
import {
  Data,
  Slot,
  Amount,
  Extra,
  Stepper,
  Note,
  Num,
  Panel,
  Result,
  Select,
  Stat,
  StoneInput,
  fmt,
} from './shared';
import { PriceDate } from './shared';
import Collection from './Collection';
export default function Calculator({ item }: { item: (typeof tools)[number] }) {
  const [key, reset] = useState(0);
  const tool = item.id;
  return (
    <>
      <div className="rc-line rc-title rc-scene">
        <div className="rc-scene-art" style={{ backgroundImage: 'url(' + item.banner + ')' }} />
        <div>
          <h1>{item.title}</h1>
          {'wiki' in item && (
            <a href={'/wiki?id=' + item.wiki} target="_blank" rel="noopener noreferrer">
              관련 문서 ↗
            </a>
          )}
        </div>
        <div className="rc-actions">
          <button className="rc-btn" onClick={() => reset(key + 1)}>
            초기화
          </button>
        </div>
      </div>
      <div key={key} className="rc-body">
        {tool === 'stone' ? (
          <Stones />
        ) : tool === 'hunt' ? (
          <Data<Mob[]> kind="mob">{(m) => <Hunt mobs={m} />}</Data>
        ) : (
          <Data<Prices> kind="price">
            {(prices) =>
              tool === 'barter' ? (
                <Barter prices={prices} />
              ) : tool === 'transcend' ? (
                <Data<Weapon[]> kind="weapon">{(w) => <Transcend prices={prices} weapons={w} />}</Data>
              ) : (
                <Data<Catalog> kind={tool}>
                  {(c) => <Collection prices={prices} entries={c.entries} box={tool === 'box'} />}
                </Data>
              )
            }
          </Data>
        )}
      </div>
    </>
  );
}
const replace = <T,>(a: T[], i: number, x: T) => a.map((v, j) => (i === j ? x : v));
function Stones() {
  const [mode, set] = useState(false),
    [values, update] = useState<number[]>(levels.map(() => 0));
  const [lines, edit] = useState(levels.map(() => ({ s: '', n: 1 })));
  let total = 0,
    invalid = false;
  if (!mode)
    values.forEach((v, i) => {
      if (Number.isNaN(v)) return;
      if (!integer(v, 0)) invalid = true;
      else total += unit(levels[i]) * v;
    });
  else
    lines.forEach(({ s, n }) => {
      if (!s.trim()) return;
      const raw = s.trim(),
        minus = raw.startsWith('-'),
        v = price(minus ? raw.slice(1) : raw);
      if (v === null || !Number.isFinite(n) || n <= 0 || n > 1000) invalid = true;
      else total += v * n * (minus ? -1 : 1);
    });
  return (
    <div className="rc-grid rc-stonegrid">
      <Panel
        title="계산 전"
        action={
          <div className="rc-tabs">
            {['단계별', '축약식'].map((s, i) => (
              <button key={s} aria-pressed={mode === !!i} onClick={() => set(!!i)}>
                {s}
              </button>
            ))}
          </div>
        }
      >
        <div className="rc-line rc-columns">
          {mode ? (
            <>
              <span>축약값</span>
              <span>배수</span>
            </>
          ) : (
            <>
              <span>강화석</span>
              <span>수량</span>
            </>
          )}
        </div>
        {mode ? (
          <>
            {lines.map((r, i) => {
              const change = (p: Partial<typeof r>) => edit(replace(lines, i, { ...r, ...p }));
              return (
                <div key={i} className="rc-formula">
                  <span className="rc-index">{i + 1}</span>
                  <StoneInput signed label={'축약값 ' + (i + 1)} value={r.s} set={(s) => change({ s })} />
                  <span>×</span>
                  <Num
                    n={r.n}
                    label={'배수 ' + (i + 1)}
                    min={0.1}
                    max={1000}
                    step={0.1}
                    set={(n) => change({ n })}
                  />
                  <button aria-label={'수식 지우기 ' + (i + 1)} onClick={() => change({ s: '', n: 1 })}>
                    ×
                  </button>
                </div>
              );
            })}
          </>
        ) : (
          levels.map((l, i) => {
            const n = values[i],
              change = (v: number) => update(replace(values, i, v)),
              name = l + '강 강화석';
            return (
              <div className="rc-line rc-item" key={l}>
                <span>
                  <Slot name={name} />
                  {l}강
                </span>
                <Stepper n={n} set={change} label={name} min={0} jump={4} />
              </div>
            );
          })
        )}
        <p className="rc-note">
          {mode
            ? '7강 1개와 6강 2개는 7162로 표기합니다. 차감할 값 앞에는 -를 붙이세요.'
            : '좌클릭 ±1　우클릭 ±4'}
        </p>
      </Panel>
      <Result
        label="계산 후"
        detail
        total={invalid ? null : Math.max(0, Math.floor(total + 1e-8))}
        why={invalid ? '축약값 또는 수량을 확인하세요.' : undefined}
      >
        {total < 0 && <p className="rc-error">차감할 강화석이 보유량보다 많습니다.</p>}
      </Result>
    </div>
  );
}
function Transcend({ weapons, prices }: { weapons: Weapon[]; prices: Prices }) {
  const [w, choose] = useState(weapons[0]),
    [scroll, pick] = useState(scrolls[0]),
    [trials, count] = useState(1);
  const [costs, edit] = useState<Record<string, string>>({});
  const [keep, toggle] = useState(false);
  if (!w) return <p>등록된 무기가 없습니다.</p>;
  const group = weapons.filter((a) => a.grade === w.grade);
  const market = Object.values(prices).find((p) => p.weaponId === w.id);
  const rows = [
    { name: market?.name ?? w.name, n: 1, key: 'MAX:' + w.id, item: market },
    ...colors.map((c, i) => ({ name: c + ' 초월석', key: c, n: w.stones[i], item: prices[6 + i] })),
  ];
  if (scrolls.indexOf(scroll) > 1)
    rows.push({
      name: scroll,
      key: scroll,
      n: 1,
      item: prices[[18, 17, 19, 20, 21, 22][scrolls.indexOf(scroll) - 2]],
    });
  const input = (r: (typeof rows)[number]) => costs[r.key] ?? defaultPrice(r.item);
  const values = rows.map((r) => (r.n ? price(input(r)) : 0));
  const ok = values.every((v) => v !== null) && integer(trials);
  const equipment = values[0] ?? 0;
  const materials = rows.reduce(
    (a, r, i) => (i === 0 ? a : a + r.n * (values[i] ?? 0)),
    scroll === scrolls[1] ? unit(7) : 0,
  );
  return (
    <div className="rc-grid">
      <Panel title="무기와 재료">
        <div className="rc-pair">
          <Select
            label="등급"
            options={Array.from(new Set(weapons.map((a) => a.grade)))}
            value={w.grade}
            onChange={(s) => choose(weapons.find((a) => a.grade === s)!)}
          />
          <Select
            label="무기"
            options={group.map((a) => a.name)}
            value={w.name}
            onChange={(s) => choose(group.find((a) => a.name === s)!)}
          />
        </div>
        <Select label="주문서" options={scrolls} value={scroll} onChange={pick} />
        <Note />
        {rows.map((r, i) => (
          <div className="rc-line rc-item" key={r.key} data-unused={!r.n}>
            <span>
              <Slot name={r.name} count={i === 0 ? undefined : r.n} />
              <span>
                {r.name}
                {i === 0 ? ' MAX' : ''}
                {!!r.n && <PriceDate item={r.item} edited={r.key in costs} />}
              </span>
            </span>
            {r.n ? (
              <StoneInput
                label={r.name + ' 단가'}
                value={input(r)}
                set={(v) => edit({ ...costs, [r.key]: v })}
              />
            ) : (
              <span>—</span>
            )}
          </div>
        ))}
        <div className="rc-line rc-item">
          시도 횟수
          <Stepper label="시도 횟수" n={trials} set={count} />
        </div>
        <label className="rc-check">
          <input type="checkbox" checked={keep} onChange={(e) => toggle(e.target.checked)} />
          무기 재사용 시 무기값은 한 번만 계산
        </label>
      </Panel>
      <Result total={ok ? equipment * (keep ? 1 : trials) + materials * trials : null} label="총 초월 비용">
        <Extra name="시도 1회" total={ok ? equipment + materials : null} />
        <Stat
          name="필요 초월석"
          value={integer(trials) ? fmt(w.stones.reduce((a, b) => a + b) * trials) + '개' : '—'}
        />
        <p className="rc-note">
          {keep
            ? '무기가 파괴되지 않고 반환되는 경우입니다.'
            : '매 시도마다 MAX 무기를 새로 준비하는 경우입니다.'}
        </p>
      </Result>
    </div>
  );
}
function Barter({ prices }: { prices: Prices }) {
  const [kind, set] = useState(Object.keys(requirements)[0]),
    [a, editA] = useState<string>(),
    [b, editB] = useState<string>();
  const inputs = [a ?? defaultPrice(prices[103]), b ?? defaultPrice(prices[104])];
  const n = requirements[kind as keyof typeof requirements];
  const x = price(inputs[0]),
    y = price(inputs[1]),
    r = x === null || y === null ? null : barter(x, y, n);
  return (
    <div className="rc-grid">
      <Panel title="최초의 정수 조합">
        <Select label="해제할 아이템" value={kind} options={Object.keys(requirements)} onChange={set} />
        <Note />
        {['정수 결정', '공허의 기운'].map((s, i) => (
          <div className="rc-line rc-item" key={s}>
            <span>
              <Slot name={s} count={i ? 3 : 5} />
              <span>
                {s}
                <PriceDate item={prices[103 + i]} edited={(i ? b : a) !== undefined} />
              </span>
            </span>
            <StoneInput label={s} value={inputs[i]} set={i ? editB : editA} />
          </div>
        ))}
        <Stat name="최초의 정수" icon value={'시도당 ' + n + '개'} />
        <p className="rc-note">최초의 정수 조합과 거래 불가 해제의 성공 확률은 각각 30%입니다.</p>
      </Panel>
      <Result total={r?.expected ?? null} label="해제 성공까지의 기댓값">
        <Extra name="정수 조합 1회" total={r?.recipe ?? null} />
        <Extra name="정수 1개 기댓값" total={r?.essence ?? null} />
        <Extra name="해제 시도 1회" total={r?.attempt ?? null} />
      </Result>
    </div>
  );
}
function Hunt({ mobs }: { mobs: Mob[] }) {
  const [mob, choose] = useState(mobs[0]),
    [kills, set] = useState(60),
    [minutes, duration] = useState(1),
    [hours, multiply] = useState(1);
  if (!mob) return <p>등록된 몬스터가 없습니다.</p>;
  const group = mobs.filter((m) => m.area === mob.area);
  const r =
    integer(kills) && integer(minutes) && integer(hours, 1, 1000) ? hunt(mob, kills, minutes, hours) : null;
  return (
    <div className="rc-grid">
      <Panel title="사냥 기록" action={<Slot name={mob.name} />}>
        <div className="rc-pair">
          <Select
            label="지역"
            value={mob.area}
            options={Array.from(new Set(mobs.map((m) => m.area)))}
            onChange={(s) => choose(mobs.find((m) => m.area === s)!)}
          />
          <Select
            label="몬스터"
            value={mob.name}
            options={group.map((m) => m.name)}
            onChange={(s) => choose(group.find((m) => m.name === s)!)}
          />
        </div>
        <div className="rc-line rc-item">
          잡은 마릿수
          <Stepper label="잡은 마릿수" n={kills} set={set} />
        </div>
        <div className="rc-line rc-item">
          측정 시간 (분)
          <Stepper label="측정 시간" n={minutes} set={duration} />
        </div>
        <div className="rc-line rc-item">
          예상 사냥 시간 (시간)
          <Stepper label="예상 사냥 시간" n={hours} max={1000} set={multiply} />
        </div>
        <p className="rc-note">
          분당 마릿수는 측정 시간을 1분으로 두고 입력하세요. 분당 처치 수와 시간당 교환 횟수는 소수점 아래를
          버립니다.
        </p>
        <Stat name={'전리품 ' + mob.stack + '개당'} value={<Amount total={price(String(mob.item))} />} />
        <Stat name="레어 단가" value={mob.rare ? <Amount total={price(String(mob.rare))} /> : '없음'} />
      </Panel>
      <Result label="예상 강화석 수익" total={r?.total ?? null}>
        <Extra name="레어 제외" total={r?.normal ?? null} />
        <Stat name="전리품" value={r ? fmt(r.loot) + '개' : '—'} />
        <Stat name="레어" value={r ? fmt(r.rare) + '개' : '—'} />
        <Stat name="주머니" value={r ? fmt(r.pockets) + '개' : '—'} />
        <p className="rc-note">기존 사냥 데이터의 교환 단가를 사용하며 주머니 가치는 합계에서 제외합니다.</p>
      </Result>
    </div>
  );
}
