import { describe, expect, it } from 'vitest';
import { MONOCHROME_KEY } from '../../lib/attributes';
import { PAGE_BUTTONS_KEY } from '../../lib/pager';
import { displayModeOf, isSettingOn } from '../../lib/settings';
import { VIM_NAVIGATION_KEY } from '../../lib/vim';

describe('isSettingOn', () => {
  it('turns monochrome on until the user stores a choice', () => {
    expect(isSettingOn(MONOCHROME_KEY, undefined)).toBe(true);
  });

  it('leaves the other settings off until the user stores a choice', () => {
    expect(isSettingOn(VIM_NAVIGATION_KEY, undefined)).toBe(false);
    expect(isSettingOn(PAGE_BUTTONS_KEY, undefined)).toBe(false);
  });

  it('follows the stored choice over the default', () => {
    expect(isSettingOn(MONOCHROME_KEY, false)).toBe(false);
    expect(isSettingOn(MONOCHROME_KEY, true)).toBe(true);
    expect(isSettingOn(VIM_NAVIGATION_KEY, true)).toBe(true);
    expect(isSettingOn(PAGE_BUTTONS_KEY, false)).toBe(false);
  });

  it('falls back to the default on a value that is not a choice', () => {
    expect(isSettingOn(MONOCHROME_KEY, 'no')).toBe(true);
    expect(isSettingOn(VIM_NAVIGATION_KEY, 1)).toBe(false);
  });
});

describe('displayModeOf', () => {
  it('keeps the default and the saved choices from older versions', () => {
    expect(displayModeOf({})).toBe('monochrome');
    expect(displayModeOf({ monochrome: true })).toBe('monochrome');
    expect(displayModeOf({ monochrome: false })).toBe('grayscale');
  });

  it('uses a valid new mode in preference to the legacy setting', () => {
    expect(displayModeOf({ displayMode: 'kaleido', monochrome: true })).toBe('kaleido');
    expect(displayModeOf({ displayMode: 'grayscale', monochrome: true })).toBe('grayscale');
    expect(displayModeOf({ displayMode: 'monochrome', monochrome: false })).toBe('monochrome');
  });

  it('falls back to the legacy setting when the new mode is invalid', () => {
    expect(displayModeOf({ displayMode: 'unknown', monochrome: false })).toBe('grayscale');
  });
});
