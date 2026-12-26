import { describe, expect, it } from 'vitest';
import { hintActionFor, hintLabels, isModifierKey, isOpenable, letterOf } from '../../lib/hints';

const press = (code: string, modifiers: Partial<Record<'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'isComposing', boolean>> = {}) => ({
  code,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  shiftKey: false,
  isComposing: false,
  ...modifiers,
});

describe('link hints', () => {
  it('starts hints with f and hints for a new tab with shift+f', () => {
    expect(hintActionFor(press('KeyF'))).toBe('click');
    expect(hintActionFor(press('KeyF', { shiftKey: true }))).toBe('tab');
    expect(hintActionFor(press('KeyF', { ctrlKey: true }))).toBeNull();
    expect(hintActionFor(press('KeyF', { metaKey: true }))).toBeNull();
    expect(hintActionFor(press('KeyG'))).toBeNull();
  });

  it('labels with single letters while they suffice', () => {
    expect(hintLabels(3, 'abc')).toEqual(['a', 'b', 'c']);
    expect(hintLabels(0, 'abc')).toEqual([]);
  });

  it('gives every target a distinct label that is no prefix of another', () => {
    for (const count of [1, 4, 13, 14, 15, 100, 500]) {
      const labels = hintLabels(count);
      expect(labels).toHaveLength(count);
      expect(new Set(labels).size).toBe(count);
      for (const label of labels) {
        expect(labels.filter((other) => other !== label && other.startsWith(label))).toEqual([]);
      }
    }
  });

  it('keeps labels as short as the count allows', () => {
    expect(Math.max(...hintLabels(14).map((label) => label.length))).toBe(1);
    expect(Math.max(...hintLabels(196).map((label) => label.length))).toBe(2);
  });

  it('tells modifiers pressed on their own from the keys of labels', () => {
    for (const code of ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'AltRight', 'MetaLeft', 'CapsLock']) {
      expect(isModifierKey(code)).toBe(true);
    }
    expect(isModifierKey('KeyS')).toBe(false);
    expect(isModifierKey('Escape')).toBe(false);
  });

  it('reads letters by key position', () => {
    expect(letterOf('KeyS')).toBe('s');
    expect(letterOf('Digit1')).toBeNull();
    expect(letterOf('Escape')).toBeNull();
  });
});

describe('isOpenable', () => {
  it('opens only web pages in a new tab', () => {
    expect(isOpenable('https://example.com/a')).toBe(true);
    expect(isOpenable('http://example.com/a')).toBe(true);
    expect(isOpenable('data:text/html,<p>x</p>')).toBe(false);
    expect(isOpenable('file:///etc/hosts')).toBe(false);
    expect(isOpenable('chrome://settings')).toBe(false);
    expect(isOpenable('not a url')).toBe(false);
  });
});
