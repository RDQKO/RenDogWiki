'use client';

import React from 'react';

export const GuideTerm = React.createContext('');

export function markGuideText(value:string, term:string):React.ReactNode {
  if (!term) return value;
  const clean = (s:string) => s.toLowerCase().normalize('NFKC').replace(/\s/g,'');
  const needle = clean(term);
  if (!needle || !clean(value).includes(needle)) return value;
  // Match the same whitespace-insensitive text as the filter without
  // replacing markup or using a user-supplied regular expression.
  let haystack = '', offset = 0;
  const start:number[] = [], end:number[] = [];
  for (const letter of value) {
    const part = clean(letter);
    for (let i=0;i<part.length;i++) {
      start.push(offset);
      end.push(offset+letter.length);
    }
    offset += letter.length;
    haystack += part;
  }
  const parts:React.ReactNode[] = [];
  let last = 0;
  for (let i=haystack.indexOf(needle);i!==-1;i=haystack.indexOf(needle,i+needle.length)) {
    if (start[i]<last) continue;
    parts.push(value.slice(last,start[i]));
    last = end[i+needle.length-1];
    parts.push(<mark className="rd-match" key={i}>{value.slice(start[i],last)}</mark>);
  }
  return [...parts,value.slice(last)];
}
