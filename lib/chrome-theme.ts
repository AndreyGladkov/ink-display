export const THEME_NAME = 'Ink Display Theme';

// Chrome uninstalls a theme disabled through chrome.management as an orphan on
// the next start up to version 154; from 155 the DISABLE_BY_ANOTHER_EXTENSION
// reason exempts it (ThemeService::RemoveUnusedThemes, theme_service.cc).
const FIRST_SAFE_TOGGLE_VERSION = 155;

export function canToggleTheme(userAgent: string): boolean {
  const version = /(?:Chrome|Chromium)\/(\d+)/.exec(userAgent)?.[1];
  return version !== undefined && Number(version) >= FIRST_SAFE_TOGGLE_VERSION;
}
