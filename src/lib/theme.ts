import type { CSSProperties } from 'react';

export type ThemePalette = {
  id: string;
  name: string;
  primary: string;
  hover?: string;
  soft?: string;
  softStrong?: string;
  border?: string;
  textLight?: string;
  textDark?: string;
};

export const DEFAULT_THEME_COLOR = '#ef007e';

export const THEME_PALETTES: ThemePalette[] = [
  { id: 'rosa', name: 'Rosa Fúcsia', primary: '#ef007e', hover: '#d9006f', soft: '#fdf2f8', softStrong: '#fce7f3', border: '#fbcfe8', textLight: '#fbcfe8', textDark: '#831843' },
  { id: 'verde-esmeralda', name: 'Verde Esmeralda', primary: '#059669', hover: '#047857', soft: '#ecfdf5', softStrong: '#d1fae5', border: '#a7f3d0', textLight: '#a7f3d0', textDark: '#064e3b' },
  { id: 'verde-salvia', name: 'Verde Sálvia', primary: '#5a7247', hover: '#495d39', soft: '#f4f7f2', softStrong: '#e6ede1', border: '#cbd9c2', textLight: '#dce6d5', textDark: '#2f3d24' },
  { id: 'amarelo-dourado', name: 'Amarelo Dourado', primary: '#ca8a04', hover: '#a16207', soft: '#fefce8', softStrong: '#fef9c3', border: '#fde047', textLight: '#fef08a', textDark: '#713f12' },
  { id: 'azul-royal', name: 'Azul Royal', primary: '#2563eb', hover: '#1d4ed8', soft: '#eff6ff', softStrong: '#dbeafe', border: '#bfdbfe', textLight: '#bfdbfe', textDark: '#1e3a8a' },
  { id: 'azul-serenidade', name: 'Azul Serenidade', primary: '#0284c7', hover: '#0369a1', soft: '#f0f9ff', softStrong: '#e0f2fe', border: '#bae6fd', textLight: '#bae6fd', textDark: '#0c4a6e' },
  { id: 'roxo-lavanda', name: 'Roxo Lavanda', primary: '#7c3aed', hover: '#6d28d9', soft: '#f5f3ff', softStrong: '#ede9fe', border: '#ddd6fe', textLight: '#ddd6fe', textDark: '#4c1d95' },
  { id: 'marsala', name: 'Marsala / Vinho', primary: '#9f1239', hover: '#881337', soft: '#fff1f2', softStrong: '#ffe4e6', border: '#fecdd3', textLight: '#fecdd3', textDark: '#4c0519' },
  { id: 'terracota', name: 'Terracota', primary: '#c2410c', hover: '#9a3412', soft: '#fff7ed', softStrong: '#ffedd5', border: '#fed7aa', textLight: '#fed7aa', textDark: '#7c2d12' },
  { id: 'turquesa', name: 'Turquesa / Tiffany', primary: '#0d9488', hover: '#0f766e', soft: '#f0fdfa', softStrong: '#ccfbf1', border: '#99f6e4', textLight: '#99f6e4', textDark: '#134e4a' },
  { id: 'laranja', name: 'Laranja Vibrante', primary: '#ea580c', hover: '#c2410c', soft: '#fff7ed', softStrong: '#ffedd5', border: '#fdba74', textLight: '#fed7aa', textDark: '#7c2d12' },
  { id: 'grafite', name: 'Grafite Clássico', primary: '#334155', hover: '#1e293b', soft: '#f8fafc', softStrong: '#e2e8f0', border: '#cbd5e1', textLight: '#e2e8f0', textDark: '#0f172a' },
];

function isValidHex(color?: string): color is string {
  return Boolean(color && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color.trim()));
}

function normalizeHex(hex: string): string {
  const clean = hex.trim().toLowerCase();
  if (clean.length === 4) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }
  return clean;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = normalizeHex(hex).slice(1);
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

function mixColors(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(
    a.r + (b.r - a.r) * weightB,
    a.g + (b.g - a.g) * weightB,
    a.b + (b.b - a.b) * weightB
  );
}

export function getResolvedTheme(themeColor?: string): Required<ThemePalette> & {
  glow: string;
  glowSubtle: string;
} {
  const primary = isValidHex(themeColor) ? normalizeHex(themeColor) : DEFAULT_THEME_COLOR;
  const preset = THEME_PALETTES.find(p => normalizeHex(p.primary) === primary);
  const { r, g, b } = hexToRgb(primary);

  const hover = preset?.hover || mixColors(primary, '#000000', 0.16);
  const soft = preset?.soft || mixColors(primary, '#ffffff', 0.93);
  const softStrong = preset?.softStrong || mixColors(primary, '#ffffff', 0.85);
  const border = preset?.border || mixColors(primary, '#ffffff', 0.72);
  const textLight = preset?.textLight || mixColors(primary, '#ffffff', 0.7);
  const textDark = preset?.textDark || mixColors(primary, '#000000', 0.45);

  return {
    id: preset?.id || 'custom',
    name: preset?.name || 'Personalizada',
    primary,
    hover,
    soft,
    softStrong,
    border,
    textLight,
    textDark,
    glow: `rgba(${r}, ${g}, ${b}, 0.30)`,
    glowSubtle: `rgba(${r}, ${g}, ${b}, 0.18)`,
  };
}

export function getThemeCssVars(themeColor?: string): CSSProperties {
  const theme = getResolvedTheme(themeColor);
  return {
    '--theme-primary': theme.primary,
    '--theme-hover': theme.hover,
    '--theme-soft': theme.soft,
    '--theme-soft-strong': theme.softStrong,
    '--theme-border': theme.border,
    '--theme-text-light': theme.textLight,
    '--theme-text-dark': theme.textDark,
    '--theme-glow': theme.glow,
    '--theme-glow-subtle': theme.glowSubtle,
  } as CSSProperties;
}
