import { MONOCHROME_KEY } from './attributes';

const ON_BY_DEFAULT: ReadonlySet<string> = new Set([MONOCHROME_KEY]);

export function isSettingOn(setting: string, stored: unknown): boolean {
  return typeof stored === 'boolean' ? stored : ON_BY_DEFAULT.has(setting);
}
