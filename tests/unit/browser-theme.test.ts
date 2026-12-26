import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIREFOX_THEME } from '../../lib/browser-theme';

const chromeTheme = JSON.parse(readFileSync('theme/manifest.json', 'utf8')).theme as {
  colors: Record<string, number[]>;
  tints: Record<string, number[]>;
};

describe('browser themes', () => {
  // Chrome draws tab dividers and the active tab in the toolbar colour, so a
  // theme cannot draw black dividers on a white strip; a light gray toolbar
  // is what makes the dividers and the active tab show on it.
  it('paints the Chrome frame in black, white and the toolbar gray', () => {
    for (const rgb of Object.values(chromeTheme.colors)) {
      expect(['0,0,0', '255,255,255', '200,200,200']).toContain(rgb.join(','));
    }
  });

  it('sets the gray active Chrome tab apart on a white strip with black text', () => {
    expect(chromeTheme.colors.frame).toEqual([255, 255, 255]);
    expect(chromeTheme.colors.background_tab).toEqual([255, 255, 255]);
    expect(chromeTheme.colors.tab_background_text).toEqual([0, 0, 0]);
    expect(chromeTheme.colors.toolbar).toEqual([200, 200, 200]);
    expect(chromeTheme.colors.tab_text).toEqual([0, 0, 0]);
    expect(chromeTheme.colors.omnibox_background).toEqual([255, 255, 255]);
  });

  it('turns Chrome toolbar buttons black', () => {
    expect(chromeTheme.tints.buttons).toEqual([-1, 0, 0]);
  });

  it('outlines the selected Firefox tab in black on a white strip', () => {
    expect(FIREFOX_THEME.colors).toMatchObject({
      frame: '#ffffff',
      tab_background_text: '#000000',
      tab_selected: '#ffffff',
      tab_text: '#000000',
      tab_line: '#000000',
      toolbar: '#ffffff',
    });
  });

  it('paints the Firefox frame only in black and white', () => {
    for (const color of Object.values(FIREFOX_THEME.colors)) {
      expect(['#000000', '#ffffff']).toContain(color);
    }
  });
});
