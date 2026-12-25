'use client';
import { useEffect, useId, useRef, useState } from 'react';
import styles from './WikiSelect.module.css';

export default function WikiSelect({
  label,
  value,
  onChange,
  options,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: React.ReactNode }>;
  disabled?: boolean;
}) {
  const id = useId(),
    root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false),
    [active, setActive] = useState(0);
  const selected = options.findIndex((option) => option.value === value);
  const show = () => {
    if (!disabled) {
      setActive(Math.max(0, selected));
      setOpen(true);
    }
  };
  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    onChange(option.value);
    setOpen(false);
    trigger.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    const menu = list.current;
    menu?.focus({ preventScroll: true });
    const row = menu?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (menu && row) {
      menu.scrollTop = row.offsetTop - (menu.clientHeight - row.offsetHeight) / 2;
    }
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useEffect(() => {
    if (open)
      document.getElementById(`${id}-option-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active, id, open]);
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  return (
    <div className={styles.field} ref={root}>
      <span className={styles.label} id={`${id}-label`}>
        {label}
      </span>
      <button
        type="button"
        ref={trigger}
        className={styles.trigger}
        disabled={disabled}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(event) => {
          if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
            event.preventDefault();
            show();
          }
        }}
      >
        <span id={`${id}-value`}>{options[selected]?.label || '선택해주세요'}</span>
        <svg viewBox="0 0 20 20" aria-hidden="true" className={open ? styles.rotated : undefined}>
          <path d="m5 7.5 5 5 5-5" />
        </svg>
      </button>
      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          className={styles.options}
          role="listbox"
          tabIndex={-1}
          aria-labelledby={`${id}-label`}
          aria-activedescendant={`${id}-option-${active}`}
          onBlur={(event) => {
            if (!root.current?.contains(event.relatedTarget as Node)) setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              setOpen(false);
              trigger.current?.focus({ preventScroll: true });
              return;
            }
            event.stopPropagation();
            if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
              trigger.current?.focus();
            } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
              event.preventDefault();
              setActive((old) =>
                event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? options.length - 1
                    : (old + (event.key === 'ArrowDown' ? 1 : -1) + options.length) %
                      options.length,
              );
            } else if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              choose(active);
            }
          }}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={option.value === value}
              data-active={active === index}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(index)}
            >
              <span>{option.label}</span>
              <span aria-hidden="true">{option.value === value ? '✓' : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
