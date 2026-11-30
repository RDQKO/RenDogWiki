import type { SVGProps } from 'react';

type IconName = 'chevron' | 'more' | 'pencil' | 'text-add' | 'unwrap' | 'trash' | 'eye';
const paths: Record<IconName, string> = {
  chevron: 'm6 9 6 6 6-6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  pencil: 'm15 5 4 4M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5Z',
  'text-add': 'M4 5h16M4 10h16M4 15h6m7-1v7m-3.5-3.5h7',
  unwrap: 'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M8 12h8',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
};

export default function CollapsibleIcon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name === 'more' ? 3.5 : 1.8} strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false" {...props}><path d={paths[name]} /></svg>;
}
