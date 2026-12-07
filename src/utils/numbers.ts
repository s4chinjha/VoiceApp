/**
 * Small, dependency-free helpers shared by the UI and the hooks.
 */

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

/** Snap a value to the nearest step, keeping float noise out of the UI. */
export function roundToStep(value: number, step: number): number {
  if (step <= 0) {
    return value;
  }
  return Math.round(value / step) * step;
}

export function formatFixed(value: number, digits = 2): string {
  return value.toFixed(digits);
}

/** 0..1 progress from character offsets reported by Android. */
export function ratio(value: number, total: number): number {
  if (!total || total <= 0) {
    return 0;
  }
  return clamp(value / total, 0, 1);
}
