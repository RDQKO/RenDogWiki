'use client';

import React, { useEffect, useRef } from 'react';

type Props = Pick<React.InputHTMLAttributes<HTMLInputElement>, 'aria-label' | 'placeholder' | 'maxLength'> & {
  value: string;
  onCommit: (value: string) => void;
};

function isolate(event: React.SyntheticEvent) {
  event.stopPropagation();
}

// Slate can treat composition events inside a void node as document input.
// Leave the IME's intermediate syllables and caret entirely with the browser.
export default function GuideTextInput({ value, onCommit, ...props }: Props) {
  const input = useRef<HTMLInputElement>(null);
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

  function finish(event: React.SyntheticEvent<HTMLInputElement>) {
    isolate(event);
    composing.current = false;
    commit(event.currentTarget.value);
  }

  return <input {...props} ref={input} defaultValue={value}
    onCompositionStart={event => { isolate(event); composing.current = true; }}
    onCompositionUpdate={isolate}
    onCompositionEnd={finish}
    onBlur={finish}
    onInput={isolate}
    onBeforeInput={isolate}
    onCopy={isolate}
    onCut={isolate}
    onPaste={isolate}
    onChange={event => {
      isolate(event);
      if (!composing.current && !(event.nativeEvent as InputEvent).isComposing) {
        commit(event.currentTarget.value);
      }
    }}
  />;
}
