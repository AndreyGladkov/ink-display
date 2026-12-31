import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shadowStyle } from '../../lib/shadow-style';

const documentStyle = readFileSync('entrypoints/ink.content/style.css', 'utf8');

describe('shadowStyle', () => {
  it('drops the root from the selectors of the marks', () => {
    const css = shadowStyle(documentStyle, 'light', false);
    expect(css).toContain('[data-ink-paper] {\n  background-color: var(--ink-display-paper) !important;');
    expect(css).toContain('[data-ink-still], [data-ink-still]::before, [data-ink-still]::after {');
    expect(css).not.toMatch(/\bhtml\b|\[data-ink-display|\[data-ink-monochrome/);
  });

  it('leaves out the rules for the root and for every element', () => {
    const css = shadowStyle(documentStyle, 'dark', true);
    expect(css).not.toContain('--ink-display-tint-warm: #222');
    expect(css).not.toContain('animation-duration');
    expect(css).not.toContain('@property');
  });

  it('keeps the rules of the state the root is in', () => {
    const frame = "[data-ink-frame='solid'] {";
    const photo = '[data-ink-photo] {';
    expect(shadowStyle(documentStyle, 'light', false)).not.toContain(frame);
    expect(shadowStyle(documentStyle, 'light', true)).toContain(frame);
    expect(shadowStyle(documentStyle, 'light', true)).not.toContain(photo);
    expect(shadowStyle(documentStyle, 'dark', true)).toContain(photo);
  });

  it('gives the top layer the filter inherited from the root', () => {
    const css = shadowStyle(documentStyle, 'light', false);
    expect(css.match(/:popover-open, :fullscreen\):not\(/g)).toHaveLength(1);
    expect(css).toContain('filter: var(--ink-display-layer-filter) !important');
  });
});
