import { MONOCHROME_KEY } from './attributes';

const ON_BY_DEFAULT: ReadonlySet<string> = new Set([MONOCHROME_KEY]);

export const DISPLAY_MODE_KEY = 'displayMode';
export const DISPLAY_MODE_KEYS = [DISPLAY_MODE_KEY, MONOCHROME_KEY];
export const DISPLAY_MODES = ['monochrome', 'grayscale', 'kaleido'] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];

export function isSettingOn(setting: string, stored: unknown): boolean {
  return typeof stored === 'boolean' ? stored : ON_BY_DEFAULT.has(setting);
}

export function isDisplayMode(value: unknown): value is DisplayMode {
  return DISPLAY_MODES.some((mode) => mode === value);
}

export function displayModeOf(stored: Record<string, unknown>): DisplayMode {
  const mode = stored[DISPLAY_MODE_KEY];
  if (isDisplayMode(mode)) return mode;
  return isSettingOn(MONOCHROME_KEY, stored[MONOCHROME_KEY]) ? 'monochrome' : 'grayscale';
}
