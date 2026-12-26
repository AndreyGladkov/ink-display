import { describe, expect, it } from 'vitest';
import { type BackdropStyle, isBackdrop, usedColorScheme } from '../../lib/surface';

describe('usedColorScheme', () => {
  it('uses the scheme the reader prefers when the page supports it', () => {
    expect(usedColorScheme('light dark', true)).toBe('dark');
    expect(usedColorScheme('light dark', false)).toBe('light');
  });

  it('falls back to the first scheme the page declares', () => {
    expect(usedColorScheme('dark', false)).toBe('dark');
    expect(usedColorScheme('only light', true)).toBe('light');
  });

  it('stays light for pages that declare none', () => {
    expect(usedColorScheme('normal', true)).toBe('light');
    expect(usedColorScheme('', true)).toBe('light');
  });
});

describe('isBackdrop', () => {
  const backdrop: BackdropStyle = {
    content: '""',
    position: 'absolute',
    zIndex: '-1',
    top: '0px',
    right: '0px',
    bottom: '0px',
    left: '0px',
    backgroundColor: 'rgb(11, 106, 162)',
    backgroundImage: 'none',
  };

  it('takes a pseudo-element stretched beneath the content for the background', () => {
    expect(isBackdrop(backdrop)).toBe(true);
    expect(isBackdrop({ ...backdrop, top: '-1px', left: '1px' })).toBe(true);
  });

  it('leaves out a pseudo-element that is not drawn', () => {
    expect(isBackdrop({ ...backdrop, content: 'none' })).toBe(false);
    expect(isBackdrop({ ...backdrop, content: 'normal' })).toBe(false);
  });

  it('leaves out an overlay stacked above the content', () => {
    expect(isBackdrop({ ...backdrop, zIndex: 'auto' })).toBe(false);
    expect(isBackdrop({ ...backdrop, zIndex: '1' })).toBe(false);
  });

  it('leaves out a pseudo-element that does not cover the element', () => {
    expect(isBackdrop({ ...backdrop, position: 'static' })).toBe(false);
    expect(isBackdrop({ ...backdrop, bottom: 'auto' })).toBe(false);
    expect(isBackdrop({ ...backdrop, left: '50%' })).toBe(false);
    expect(isBackdrop({ ...backdrop, top: '4px' })).toBe(false);
  });

  it('leaves out a picture', () => {
    expect(isBackdrop({ ...backdrop, backgroundImage: 'url("photo.jpg")' })).toBe(false);
  });
});
