import type { BannerCardData, BannerCardRowElement } from '@/types/slate';

export const DEFAULT_BANNER_COLOR = '#86b85b';
export const emptyBannerCard = (): BannerCardData => ({ title: '', subtitle: '', url: '', iconUrl: '', bannerUrl: '', badge: '', imagePosition: 78 });
export function normalizeBannerColor(value: unknown): string {
  const hex = String(value ?? '').trim();
  if (/^#[\da-f]{3}$/i.test(hex)) return '#' + [...hex.slice(1)].map(c => c + c).join('').toLowerCase();
  return /^#[\da-f]{6}$/i.test(hex) ? hex.toLowerCase() : DEFAULT_BANNER_COLOR;
}

/** Stored document values may come from pasted Slate fragments as well as the form. */
export function safeBannerUrl(value: unknown, image = false): string {
  const url = typeof value === 'string' ? value.trim() : '';
  if (!url || /[\u0000-\u0020\u007f\\]/.test(url)) return '';
  if (image && /\.(mp4|webm|mov|m4v|ogg|avi|mkv)(?:[?#]|$)/i.test(url)) return '';
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  if (!image && /^#[^\s]*$/.test(url)) return url;
  try { const parsed = new URL(url); return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? url : ''; }
  catch { return ''; }
}

export function normalizeBannerRow(value: Partial<BannerCardRowElement> | null | undefined): BannerCardRowElement {
  const columns = value?.columns === 2 ? 2 : 1;
  const string = (v: unknown, limit: number) => typeof v === 'string' ? v.trim().slice(0, limit) : '';
  const cards = Array.from({ length: columns }, (_, index) => {
    const card = value?.cards?.[index];
    const position = Number(card?.imagePosition);
    return {
      title: string(card?.title, 120), subtitle: string(card?.subtitle, 240), badge: string(card?.badge, 100),
      url: safeBannerUrl(card?.url), iconUrl: safeBannerUrl(card?.iconUrl, true), bannerUrl: safeBannerUrl(card?.bannerUrl, true),
      imagePosition: Number.isFinite(position) ? Math.max(0, Math.min(100, position)) : 78,
    };
  });
  return { type: 'banner-card-row', columns, accentColor: normalizeBannerColor(value?.accentColor), cards, children: [{ text: '' }] };
}

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function mix(color: string, base: string, amount: number) {
  const a = rgb(color), b = rgb(base);
  return '#' + a.map((v, i) => Math.round(v * amount + b[i] * (1 - amount)).toString(16).padStart(2, '0')).join('');
}
function luminance(hex: string) {
  const v = rgb(hex).map(n => { const s = n / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; });
  return v[0] * .2126 + v[1] * .7152 + v[2] * .0722;
}
export function bannerContrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
function readable(text: string, background: string) {
  if (bannerContrast(text, background) >= 4.5) return text;
  return bannerContrast('#000000', background) > bannerContrast('#ffffff', background) ? '#000000' : '#ffffff';
}
export function bannerPalette(value: unknown, dark: boolean) {
  const accent = normalizeBannerColor(value);
  const background = mix(accent, dark ? '#14231c' : '#ffffff', dark ? .17 : .10);
  const text = readable(mix(accent, dark ? '#ffffff' : '#102119', dark ? .24 : .22), background);
  const badge = mix(accent, dark ? '#14231c' : '#ffffff', dark ? .42 : .56);
  return { background, text, muted: readable(mix(text, background, .82), background), border: mix(accent, dark ? '#415746' : '#d4dfd0', .35), badge,
    badgeText: readable(mix(accent, dark ? '#ffffff' : '#102119', .18), badge) };
}
