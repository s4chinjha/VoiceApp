/**
 * Design tokens. Single source of truth for colours, spacing and radii so the
 * three screens stay visually consistent without a UI library.
 */
export const colors = {
  background: '#080D1A',
  surface: '#111A2E',
  surfaceRaised: '#18233C',
  surfaceSunken: '#0C1424',
  border: '#243154',
  borderStrong: '#32446E',
  primary: '#6D8BFF',
  primaryDark: '#4A67D6',
  primarySoft: 'rgba(109, 139, 255, 0.16)',
  accent: '#3DDC97',
  accentSoft: 'rgba(61, 220, 151, 0.14)',
  warning: '#FFC46B',
  warningSoft: 'rgba(255, 196, 107, 0.14)',
  danger: '#FF6B7A',
  dangerSoft: 'rgba(255, 107, 122, 0.14)',
  text: '#F2F5FF',
  textMuted: '#94A3C4',
  textDim: '#65749A',
  white: '#FFFFFF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
} as const;

export const fontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 22,
  xxl: 28,
} as const;
