/**
 * Design tokens. Plain light surfaces, one accent colour, no gradients and no
 * shadows. The whole app is meant to read like a simple form.
 */
export const colors = {
  background: '#FFFFFF',
  surface: '#F4F4F4',
  surfaceRaised: '#E5E5E5',
  surfaceSunken: '#F4F4F4',
  border: '#DDDDDD',
  borderStrong: '#C4C4C4',
  primary: '#1F6FEB',
  primaryDark: '#1A5FC7',
  primarySoft: 'rgba(31, 111, 235, 0.08)',
  accent: '#1A7F37',
  accentSoft: 'rgba(26, 127, 55, 0.08)',
  warning: '#8A5A00',
  warningSoft: 'rgba(138, 90, 0, 0.08)',
  danger: '#B00020',
  dangerSoft: 'rgba(176, 0, 32, 0.07)',
  text: '#111111',
  textMuted: '#666666',
  textDim: '#999999',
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
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  pill: 999,
} as const;

export const fontSize = {
  xs: 12,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 22,
  xxl: 28,
} as const;
