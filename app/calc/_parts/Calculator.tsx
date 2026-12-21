'use client';
import { useEffect, useState } from 'react';
import { readLocalStorage, writeLocalStorage } from '@lib/browserStorage';
import {
  barter,
  hunt,
  compact,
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
import { Data, Icon, Note, Num, Panel, Result, Select, Stat, StoneInput, fmt } from './shared';
import Collection from './Collection';
export default function Calculator({ tool }: { tool: string }) {
  const [key, reset] = useState(0);
  return (
    <div key={key} className="rc-body">
      <div className="rc-line rc-actions">
        <span>입력한 값은 바로 계산됩니다.</span>
        <button onClick={() => reset(key + 1)}>↺ 초기화</button>
      </div>
      {tool === 'stone' ? (
        <Stones />
      ) : tool === 'barter' ? (
        <Barter />
      ) : tool === 'hunt' ? (
        <Data<Mob[]> kind="mob">{(m) => <Hunt mobs={m} />}</Data>
      ) : tool === 'transcend' ? (
        <Data<Weapon[]> kind="weapon">{(w) => <Transcend weapons={w} />}</Data>
      ) : (
        <Data<Catalog> kind={tool}>{(c) => <Collection entries={c.entries} box={tool === 'box'} />}</Data>
      )}
    </div>
  );
}
const replace = <T,>(a: T[], i: number, x: T) => a.map((v, j) => (i === j ? x : v));
function Stones() {
  const [mode, set] = useState(false),
    [values, update] = useState<number[]>(levels.map(() => 0));
  const [lines, edit] = useState(levels.map(() => ({ s: '', n: 1 })));
  const [notes, memo] = useState(levels.map(() => ''));
  useEffect(() => {
    memo(levels.map((l) => readLocalStorage('rdcalc:note:' + l) || ''));
  }, []);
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
    <div className="rc-grid">
      <Panel
        title="보유 강화석"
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
        {mode ? (
          <>
            <p className="rc-note">
              한 줄마다 축약값과 배수를 입력하세요. 7162는 7강 1개와 6강 2개입니다. 빼려면 앞에 − 기호를
              붙이세요. 메모는 이 브라우저에 저장됩니다.
            </p>
            {lines.map((r, i) => {
              const change = (p: Partial<typeof r>) => edit(replace(lines, i, { ...r, ...p }));
              return (
                <div key={i} className="rc-formula">
                  <input
                    aria-label={'메모 ' + (i + 1)}
                    placeholder="메모"
                    maxLength={8}
                    value={notes[i]}
                    onChange={(e) => {
                      memo(replace(notes, i, e.target.value));
                      writeLocalStorage('rdcalc:note:' + levels[i], e.target.value);
                    }}
                  />
                  <input
                    placeholder={i === 0 ? '예) 7162' : '축약값'}
                    aria-label={'축약값 ' + (i + 1)}
                    value={r.s}
                    maxLength={36}
                    onChange={(e) => change({ s: e.target.value })}
                  />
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
                  <Icon name={name} />
                  {name}
                </span>
                <div className="rc-step">
                  <button aria-label={l + '강 감소'} onClick={() => change(Math.max(0, (n || 0) - 1))}>
                    −
                  </button>
                  <Num n={n} set={change} label={name} min={0} />
                  <button aria-label={l + '강 증가'} onClick={() => change(Math.min(1000000, (n || 0) + 1))}>
                    +
                  </button>
                </div>
              </div>
            );
          })
        )}
      </Panel>
      <Result
        label="환산 결과"
        detail
        total={invalid ? null : Math.max(0, Math.floor(total + 1e-8))}
        why={invalid ? '축약값 또는 수량을 확인하세요.' : undefined}
      >
        <p className="rc-note">
          {total < 0
            ? '보유량보다 차감할 강화석이 많습니다. '
            : '종류별 강화석 4개를 한 단계 높은 강화석 1개로 합산합니다. '}
          10강은 더 이상 합쳐지지 않습니다.
        </p>
      </Result>
    </div>
  );
}
function Transcend({ weapons }: { weapons: Weapon[] }) {
  const [w, choose] = useState(weapons[0]),
    [scroll, pick] = useState(scrolls[0]),
    [trials, count] = useState(1);
  const [costs, edit] = useState<Record<string, string>>({});
  const [keep, toggle] = useState(false);
  if (!w) return <p>등록된 무기가 없습니다.</p>;
  const group = weapons.filter((a) => a.grade === w.grade);
  const rows = [
    { name: w.name, n: 1, key: 'MAX:' + w.name },
    ...colors.map((c, i) => ({ name: c + ' 초월석', key: c, n: w.stones[i] })).filter((r) => r.n),
  ];
  if (scrolls.indexOf(scroll) > 1) rows.push({ name: scroll, key: scroll, n: 1 });
  const values = rows.map((r) => price(costs[r.key] || ''));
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
        <div className="rc-stones">
          {colors.map((c, i) => (
            <div key={c} aria-label={c + ' ' + w.stones[i] + '개'}>
              <Icon name={c + ' 초월석'} />
              <span>{c}</span>
              <b>{w.stones[i]}</b>
            </div>
          ))}
        </div>
        <Select label="주문서" options={scrolls} value={scroll} onChange={pick} />
        <Note />
        {rows.map((r, i) => (
          <div className="rc-line rc-item" key={r.key}>
            <span>
              <Icon name={r.name} />
              {r.name} {i === 0 ? 'MAX' : '× ' + r.n}
            </span>
            <StoneInput
              label={r.name + ' 단가'}
              value={costs[r.key] || ''}
              set={(v) => edit({ ...costs, [r.key]: v })}
            />
          </div>
        ))}
        <label className="rc-line rc-item">
          시도 횟수
          <Num label="시도 횟수" n={trials} set={count} />
        </label>
        <label className="rc-check">
          <input type="checkbox" checked={keep} onChange={(e) => toggle(e.target.checked)} />
          무기 재사용 시 무기값은 한 번만 계산
        </label>
      </Panel>
      <Result total={ok ? equipment * (keep ? 1 : trials) + materials * trials : null} label="총 초월 비용">
        <Stat name="시도 1회" value={ok ? compact(equipment + materials) : '—'} />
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
function Barter() {
  const [kind, set] = useState(Object.keys(requirements)[0]),
    [a, editA] = useState(''),
    [b, editB] = useState('');
  const n = requirements[kind as keyof typeof requirements];
  const x = price(a),
    y = price(b),
    r = x === null || y === null ? null : barter(x, y, n);
  return (
    <div className="rc-grid">
      <Panel title="최초의 정수 조합">
        <Select label="해제할 아이템" value={kind} options={Object.keys(requirements)} onChange={set} />
        <Note />
        {['정수 결정', '공허의 기운'].map((s, i) => (
          <div className="rc-line rc-item" key={s}>
            <span>
              <Icon name={s} />
              {s} × {i ? 3 : 5}
            </span>
            <StoneInput label={s} value={i ? b : a} set={i ? editB : editA} />
          </div>
        ))}
        <Stat name="최초의 정수" icon value={'시도당 ' + n + '개'} />
        <p className="rc-note">최초의 정수 조합과 거래 불가 해제의 성공 확률은 각각 30%입니다.</p>
      </Panel>
      <Result total={r?.expected ?? null} label="해제 성공까지의 기댓값">
        <Stat name="정수 조합 1회" value={r ? compact(r.recipe) : '—'} />
        <Stat name="정수 1개 기댓값" value={r ? compact(r.essence) : '—'} />
        <Stat name="해제 시도 1회" value={r ? compact(r.attempt) : '—'} />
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
      <Panel title="사냥 기록" action={<Icon name={mob.name} />}>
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
        <div className="rc-pair">
          <label className="rc-field">
            잡은 마릿수
            <Num label="잡은 마릿수" n={kills} set={set} />
          </label>
          <label className="rc-field">
            측정 시간 (분)
            <Num label="측정 시간" n={minutes} set={duration} />
          </label>
        </div>
        <label className="rc-field">
          예상 사냥 시간 (시간)
          <Num label="예상 사냥 시간" n={hours} max={1000} set={multiply} />
        </label>
        <p className="rc-note">
          분당 마릿수는 측정 시간을 1분으로 두고 입력하세요. 분당 처치 수와 시간당 교환 횟수는 소수점 아래를
          버립니다.
        </p>
        <Stat name={'전리품 ' + mob.stack + '개당'} value={mob.item} />
        <Stat name="레어 단가" value={mob.rare || '없음'} />
      </Panel>
      <Result label="예상 강화석 수익" total={r?.total ?? null}>
        <Stat name="레어 제외" value={r ? compact(r.normal) : '—'} />
        <Stat name="전리품" value={r ? fmt(r.loot) + '개' : '—'} />
        <Stat name="레어" value={r ? fmt(r.rare) + '개' : '—'} />
        <Stat name="주머니" value={r ? fmt(r.pockets) + '개' : '—'} />
        <p className="rc-note">기존 사냥 데이터의 교환 단가를 사용하며 주머니 가치는 합계에서 제외합니다.</p>
      </Result>
    </div>
  );
}
