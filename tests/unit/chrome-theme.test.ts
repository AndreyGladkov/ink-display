import { describe, expect, it } from 'vitest';
import { canToggleTheme } from '../../lib/chrome-theme';

const userAgent = (version: number) =>
  `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0.0.0 Safari/537.36`;

describe('canToggleTheme', () => {
  it('toggles the theme from Chrome 155 on', () => {
    expect(canToggleTheme(userAgent(155))).toBe(true);
    expect(canToggleTheme(userAgent(159))).toBe(true);
    expect(canToggleTheme(userAgent(159).replace('Chrome', 'HeadlessChrome'))).toBe(true);
  });

  it('leaves the theme alone where Chrome would uninstall it once disabled', () => {
    expect(canToggleTheme(userAgent(154))).toBe(false);
    expect(canToggleTheme(userAgent(120))).toBe(false);
  });

  it('leaves the theme alone in browsers without a Chrome version', () => {
    expect(canToggleTheme('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe(false);
  });
});
