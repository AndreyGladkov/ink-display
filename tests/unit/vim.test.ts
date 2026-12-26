import { describe, expect, it } from 'vitest';
import { EdgeKeys, pageDistance, pagePosition, stepFor } from '../../lib/vim';

const press = (code: string, modifiers: Partial<Record<'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'isComposing', boolean>> = {}) => ({
  code,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  shiftKey: false,
  isComposing: false,
  ...modifiers,
});

describe('vim navigation', () => {
  it('maps hjkl to page turns along both axes', () => {
    expect(stepFor(press('KeyJ'))).toEqual({ axis: 'y', sign: 1 });
    expect(stepFor(press('KeyK'))).toEqual({ axis: 'y', sign: -1 });
    expect(stepFor(press('KeyH'))).toEqual({ axis: 'x', sign: -1 });
    expect(stepFor(press('KeyL'))).toEqual({ axis: 'x', sign: 1 });
  });

  it('leaves other keys and shortcuts with modifiers to the page', () => {
    expect(stepFor(press('KeyG'))).toBeNull();
    for (const modifier of ['ctrlKey', 'altKey', 'metaKey', 'shiftKey', 'isComposing'] as const) {
      expect(stepFor(press('KeyJ', { [modifier]: true }))).toBeNull();
    }
  });

  it('turns a screen minus the overlap and the pinned bars', () => {
    expect(pageDistance(1000, 0, 40)).toBe(960);
    expect(pageDistance(1000, 100, 40)).toBe(860);
  });

  it('turns at least half a screen when pinned bars take most of it', () => {
    expect(pageDistance(1000, 700, 40)).toBe(500);
  });

  it('jumps to the start on gg and to the end on G', () => {
    const edges = new EdgeKeys();
    expect(edges.read(press('KeyG'))).toBe('pending');
    expect(edges.read(press('KeyG'))).toBe('start');
    expect(edges.read(press('KeyG', { shiftKey: true }))).toBe('end');
    expect(edges.read(press('KeyG'))).toBe('pending');
    expect(edges.read(press('KeyG', { shiftKey: true }))).toBe('end');
  });

  it('drops a waiting g on any other key and leaves g with modifiers to the page', () => {
    const edges = new EdgeKeys();
    edges.read(press('KeyG'));
    expect(edges.read(press('KeyJ'))).toBeNull();
    expect(edges.read(press('KeyG'))).toBe('pending');
    for (const modifier of ['ctrlKey', 'altKey', 'metaKey', 'isComposing'] as const) {
      expect(edges.read(press('KeyG', { [modifier]: true }))).toBeNull();
    }
    expect(edges.read(press('KeyG'))).toBe('pending');
  });

  it('counts pages in the turns j makes, the last partial one included', () => {
    expect(pagePosition(0, 250, 100)).toEqual({ page: 1, pages: 4, atStart: true, atEnd: false });
    expect(pagePosition(100, 250, 100)).toEqual({ page: 2, pages: 4, atStart: false, atEnd: false });
    expect(pagePosition(200, 250, 100)).toEqual({ page: 3, pages: 4, atStart: false, atEnd: false });
    expect(pagePosition(250, 250, 100)).toEqual({ page: 4, pages: 4, atStart: false, atEnd: true });
  });

  it('numbers a page scrolled to by hand after the nearest turn, short of the last', () => {
    expect(pagePosition(140, 250, 100).page).toBe(2);
    expect(pagePosition(160, 250, 100).page).toBe(3);
    expect(pagePosition(240, 250, 100).page).toBe(3);
  });

  it('leaves no page to a fraction of a pixel', () => {
    expect(pagePosition(200, 200.5, 100)).toEqual({ page: 3, pages: 3, atStart: false, atEnd: true });
    expect(pagePosition(0, 0.5, 100)).toEqual({ page: 1, pages: 1, atStart: true, atEnd: true });
  });
});
