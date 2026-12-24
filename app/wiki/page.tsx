import '@wiki/css/wiki.css';
import '@wiki/css/reading.css';
import WikiClient from './WikiClient';
import PalettePreview from './design-review/PalettePreview';

export default function WikiPage() {
  if (process.env.NODE_ENV === 'development' || process.env.VERCEL_ENV === 'preview') {
    return <PalettePreview><WikiClient /></PalettePreview>;
  }
  return <div className="wiki-app"><WikiClient /></div>;
}
