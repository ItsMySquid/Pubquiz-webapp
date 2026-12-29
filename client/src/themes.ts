import type { CSSProperties } from 'vue';
export const themes = Object.fromEntries(['licht', 'donker'].map((name, index) => {
  const prefix = index ? 'dark' : 'light';
  return [name, { name, backgroundColor: `var(--${prefix}-bg)`, panelColor: `var(--${prefix}-panel)`, textColor: `var(--${prefix}-text)`, accentColor: `var(--${prefix}-accent)`, accentColor2: `var(--${prefix}-accent2)`, fontFamily: 'var(--font-system)', backgroundImage: '', logo: '' }];
})) as Record<string, any>;
export const safeMedia = (url: unknown): string => typeof url === 'string' && (/^https?:\/\//i.test(url) || /^\/(uploads|media)\/[a-zA-Z0-9.-]+$/.test(url)) ? url : '';
export function themeStyle(theme: any = {}): CSSProperties {
  const value = { ...themes.licht, ...theme };
  const image = safeMedia(value.backgroundImage).replace(/["\\\n\r]/g, '');
  return { '--quiz-bg': value.backgroundColor, '--quiz-panel': value.panelColor, '--quiz-text': value.textColor, '--quiz-accent': value.accentColor, '--quiz-accent2': value.accentColor2, '--font-body': value.fontFamily, backgroundImage: image ? `url("${image}")` : undefined } as CSSProperties;
}
export const colorValue = (value: string) => value?.startsWith('var(') ? getComputedStyle(document.documentElement).getPropertyValue(value.slice(4, -1)).trim() : value;
