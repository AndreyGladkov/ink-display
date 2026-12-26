import { describe, expect, it } from 'vitest';
import { centringOffset, findInTexts, firstBelow, nextIndex, PageSearch, searchKeyFor } from '../../lib/search';

const press = (code: string, modifiers: Partial<Record<'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'isComposing', boolean>> = {}) => ({
  code,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  shiftKey: false,
  isComposing: false,
  ...modifiers,
});

describe('search keys', () => {
  it('opens the search with slash and steps with n and shift+n', () => {
    expect(searchKeyFor(press('Slash'))).toBe('open');
    expect(searchKeyFor(press('KeyN'))).toBe('next');
    expect(searchKeyFor(press('KeyN', { shiftKey: true }))).toBe('previous');
  });

  it('leaves shortcuts with modifiers and shift+slash to the browser and the page', () => {
    expect(searchKeyFor(press('Slash', { shiftKey: true }))).toBeNull();
    expect(searchKeyFor(press('KeyN', { metaKey: true }))).toBeNull();
    expect(searchKeyFor(press('KeyN', { ctrlKey: true }))).toBeNull();
    expect(searchKeyFor(press('KeyJ'))).toBeNull();
  });
});

describe('findInTexts', () => {
  const at = (node: number, start: number, length: number) => ({
    start: { node, offset: start },
    end: { node, offset: start + length },
  });

  it('finds every match in every text in order', () => {
    expect(findInTexts(['a cat and a cat', 'no', 'cat'], 'cat')).toEqual([at(0, 2, 3), at(0, 12, 3), at(2, 0, 3)]);
  });

  it('ignores case for a lower case query and keeps it for one with capitals', () => {
    expect(findInTexts(['Portfolio PORTFOLIO portfolio'], 'portfolio')).toHaveLength(3);
    expect(findInTexts(['Portfolio PORTFOLIO portfolio'], 'PORTFOLIO')).toEqual([at(0, 10, 9)]);
  });

  it('does not overlap matches and finds nothing for an empty query', () => {
    expect(findInTexts(['aaaa'], 'aa')).toEqual([at(0, 0, 2), at(0, 2, 2)]);
    expect(findInTexts(['text'], '')).toEqual([]);
  });

  it('finds phrases that inline elements split into several texts of one block', () => {
    expect(findInTexts(['read the ', 'docs', ' first'], 'the docs', ['p', 'p', 'p'])).toEqual([
      { start: { node: 0, offset: 5 }, end: { node: 1, offset: 4 } },
    ]);
  });

  it('does not run a phrase on from one block into the next', () => {
    expect(findInTexts(['the', 'docs'], 'the docs', ['h1', 'p'])).toEqual([]);
    expect(findInTexts(['the', 'docs'], 'thedocs', ['h1', 'p'])).toEqual([]);
  });

  it('matches any run of white space, non-breaking spaces included, with a space', () => {
    expect(findInTexts(['New\u00a0York and new\n   york'], 'new york')).toEqual([at(0, 0, 8), at(0, 13, 11)]);
    expect(findInTexts(['New', ' ', 'York'], 'new  york', ['p', 'p', 'p'])).toEqual([
      { start: { node: 0, offset: 0 }, end: { node: 2, offset: 4 } },
    ]);
  });

  it('keeps offsets in step with the text around letters whose lower case is longer', () => {
    expect(findInTexts(['İstanbul cat'], 'cat')).toEqual([at(0, 9, 3)]);
  });

  it('keeps offsets in step after runs of white space folded within a text and across texts', () => {
    expect(findInTexts(['a   b    c d'], 'c d')).toEqual([at(0, 9, 3)]);
    expect(findInTexts(['a  ', '  b c'], 'b c', ['p', 'p'])).toEqual([at(1, 2, 3)]);
    expect(findInTexts(['a  ', '  b'], 'a b', ['p', 'p'])).toEqual([
      { start: { node: 0, offset: 0 }, end: { node: 1, offset: 3 } },
    ]);
  });

  it('finds matches at the starts of blocks after a break', () => {
    expect(findInTexts(['one', 'two two'], 'two', ['h1', 'p'])).toEqual([at(1, 0, 3), at(1, 4, 3)]);
  });
});

describe('nextIndex', () => {
  it('starts from the first match below the top of the screen', () => {
    expect(nextIndex(5, null, 2, 'next')).toBe(2);
    expect(nextIndex(5, null, 2, 'previous')).toBe(1);
  });

  it('steps from the current match and wraps around', () => {
    expect(nextIndex(5, 3, 0, 'next')).toBe(4);
    expect(nextIndex(5, 4, 0, 'next')).toBe(0);
    expect(nextIndex(5, 0, 0, 'previous')).toBe(4);
  });
});

describe('firstBelow', () => {
  const bottoms = [-300, -100, -1, 0, 20, 400, 900];

  it('finds the first match whose bottom is below the top of the screen', () => {
    expect(firstBelow(bottoms.length, (i) => bottoms[i]!)).toBe(4);
  });

  it('measures only a few matches', () => {
    const measured: number[] = [];
    const many = Array.from({ length: 100000 }, (_, i) => i - 60000);
    expect(firstBelow(many.length, (i) => (measured.push(i), many[i]!))).toBe(60001);
    expect(measured.length).toBeLessThanOrEqual(17);
  });

  it('starts over from the first match when all lie above', () => {
    expect(firstBelow(3, () => -10)).toBe(0);
  });
});

describe('PageSearch keys', () => {
  const search = new PageSearch({} as Document, '');

  it('leaves the keys of an input method composing text to the field', () => {
    expect(search.handleKey({ code: 'Enter', isComposing: true, keyCode: 229 })).toBe(false);
    expect(search.handleKey({ code: 'Enter', isComposing: false, keyCode: 229 })).toBe(false);
    expect(search.handleKey({ code: 'Escape', isComposing: true, keyCode: 229 })).toBe(false);
  });

  it('closes on Escape', () => {
    expect(search.handleKey({ code: 'Escape', isComposing: false, keyCode: 27 })).toBe(true);
  });
});

describe('centringOffset', () => {
  const box = { left: 0, top: 0, width: 800, height: 600 };

  it('centres the match vertically wherever it is', () => {
    expect(centringOffset({ left: 10, top: 2000, width: 40, height: 20 }, box).top).toBe(1710);
    expect(centringOffset({ left: 10, top: -500, width: 40, height: 20 }, box).top).toBe(-790);
  });

  it('scrolls sideways only to bring a match out of sight into the middle', () => {
    expect(centringOffset({ left: 10, top: 0, width: 40, height: 20 }, box).left).toBe(0);
    expect(centringOffset({ left: 1200, top: 0, width: 40, height: 20 }, box).left).toBe(820);
  });
});
