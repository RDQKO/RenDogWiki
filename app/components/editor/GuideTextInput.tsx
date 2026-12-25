'use client';

import React, { useEffect, useRef } from 'react';

type Props = Pick<React.InputHTMLAttributes<HTMLInputElement>, 'aria-label' | 'placeholder' | 'maxLength'> & {
  value: string;
  onCommit: (value: string) => void;
  multiline?: boolean;
};
type Field = HTMLInputElement | HTMLTextAreaElement;

function isolate(event: React.SyntheticEvent) {
  event.stopPropagation();
}

// Slate can treat composition events inside a void node as document input.
// Leave the IME's intermediate syllables and caret entirely with the browser.
export default function GuideTextInput({ value, onCommit, multiline, ...props }: Props) {
  const input = useRef<Field | null>(null);
  const composing = useRef(false);
  const committed = useRef(value);

  useEffect(() => {
    committed.current = value;
    const el = input.current;
    if (el && !composing.current && el.value !== value) el.value = value;
  }, [value]);

  function commit(next: string) {
    if (committed.current === next) return;
    committed.current = next;
    onCommit(next);
  }

  function finish(event: React.SyntheticEvent<Field>) {
    isolate(event);
    composing.current = false;
    commit(event.currentTarget.value);
  }

  const field = {
    ...props,
    ref: (el: Field | null) => { input.current = el; },
    defaultValue: value,
    onCompositionStart(event: React.CompositionEvent<Field>) { isolate(event); composing.current = true; },
    onCompositionUpdate: isolate,
    onCompositionEnd: finish,
    onBlur: finish,
    onInput: isolate,
    onBeforeInput: isolate,
    onCopy: isolate,
    onCut: isolate,
    onPaste: isolate,
    onChange(event: React.ChangeEvent<Field>) {
      isolate(event);
      if (!composing.current && !(event.nativeEvent as InputEvent).isComposing) {
        commit(event.currentTarget.value);
      }
    },
  };
  return multiline ? <textarea {...field} rows={2} /> : <input {...field}/>;
}
