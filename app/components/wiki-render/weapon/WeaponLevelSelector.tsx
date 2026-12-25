import React from 'react';
import { isMaxLevelLabel, normalizeWeaponLevelLabels } from './weaponViewModel';

type Props = {
  name: string;
  levelLabels: string[];
  selectedIndex: number | null;
  onChange?: (index: number) => void;
  spiritLayout: boolean;
};

const columns = 3;

export default function WeaponLevelSelector({ name, levelLabels, selectedIndex, onChange, spiritLayout }: Props) {
  const [open, setOpen] = React.useState(false);
  const menuId = React.useId();
  const control = React.useRef<HTMLDivElement>(null);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const options = React.useRef<HTMLDivElement>(null);
  const labels = normalizeWeaponLevelLabels(levelLabels, spiritLayout);
  const current = selectedIndex == null ? '-' : labels[selectedIndex] ?? '-';
  const max = isMaxLevelLabel(current);
  const fullLabel = (i: number) =>
    isMaxLevelLabel(labels[i]) && levelLabels[i] !== labels[i]
      ? levelLabels[i] + ' MAX' : labels[i];

  React.useEffect(() => {
    if (!open) return;
    // Leave room for the sticky header when the panel opens above a low card.
    const position = () => {
      const bounds = trigger.current?.getBoundingClientRect();
      const menu = options.current;
      if (!bounds || !menu) return;
      const below = window.innerHeight - bounds.bottom - 12;
      const above = bounds.top - 96;
      menu.dataset.above = String(menu.offsetHeight > below && above > below);
    };
    position();
    window.addEventListener('resize', position);
    const outside = (event: PointerEvent) => {
      if (!control.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', position);
    };
  }, [open]);

  function focusOption(i: number) {
    options.current?.querySelectorAll('button')[i]?.focus();
  }

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function navigate(e: React.KeyboardEvent<HTMLDivElement>) {
    if (open && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.target === trigger.current) {
      setOpen(true);
      requestAnimationFrame(() => focusOption(selectedIndex ?? 0));
      return;
    }

    const index = Number((e.target as HTMLElement).dataset.index);
    const last = labels.length - 1;
    const destinations: Record<string, number> = {
      ArrowUp: index - columns, ArrowDown: index + columns,
      ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last,
    };
    focusOption(Math.min(last, Math.max(0, destinations[e.key])));
  }

  return (
    <div className="weapon-level-selector" data-wiki-part="weapon-level-selector"
      ref={control} onKeyDown={navigate}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button ref={trigger} type="button" className="weapon-level-selector__trigger"
        aria-expanded={open} aria-controls={open ? menuId : undefined}
        aria-label={`${name} 강화 단계 선택, 현재 ${selectedIndex == null ? '-' : fullLabel(selectedIndex)}`}
        data-max={max}
        onClick={e => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(!open);
          if (!open && e.detail === 0) requestAnimationFrame(() => focusOption(selectedIndex ?? 0));
        }}>
        <small>강화</small>
        <b>{max ? 'MAX' : current}</b>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none">
          <path d="M5 9l7 7 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="weapon-level-selector__menu" id={menuId} role="group"
          aria-label={`${name} 강화 단계`} ref={options}
          onMouseDown={e => { e.preventDefault(); e.stopPropagation(); }}>
          <div className="weapon-level-selector__heading">
            강화 단계 <span>{selectedIndex == null ? '-' : levelLabels[selectedIndex]}</span>
          </div>
          {labels.map((label, i) => {
            const isMax = isMaxLevelLabel(label);
            return (
              <button key={i} type="button" className="weapon-level-selector__option"
                aria-label={fullLabel(i)} aria-pressed={selectedIndex === i}
                data-index={i} data-max={isMax}
                style={isMax && i === labels.length - 1 ? { gridColumn: `span ${columns - i % columns}` } : undefined}
                onClick={e => {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange?.(i);
                  close();
                }}>
                {isMax ? 'MAX' : label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
