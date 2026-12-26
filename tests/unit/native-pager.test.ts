import { expect, test } from 'vitest';
import { commandOf, displayOf, isSamePlace, isTellable } from '../../lib/native-pager';
import { pagePosition } from '../../lib/vim';

test('only page turns and jumps to an end are taken as commands', () => {
  expect(commandOf({ turn: 1 })).toEqual({ turn: 1 });
  expect(commandOf({ turn: -1 })).toEqual({ turn: -1 });
  expect(commandOf({ jump: 'end' })).toEqual({ jump: 'end' });
  for (const message of [null, undefined, 'turn', {}, { turn: 2 }, { jump: 'middle' }]) expect(commandOf(message)).toBeNull();
});

test('a place is told again only when it changed', () => {
  const place = { page: 2, pages: 5, atStart: false, atEnd: false, zoomed: false };
  expect(isSamePlace(null, place)).toBe(false);
  expect(isSamePlace({ ...place }, place)).toBe(true);
  expect(isSamePlace({ ...place, pages: 6 }, place)).toBe(false);
  expect(isSamePlace({ ...place, zoomed: true }, place)).toBe(false);
});

test('the display settings are read whole or not at all', () => {
  expect(displayOf({ display: { enabled: false, excluded: ['a.com'] } })).toEqual({ enabled: false, excluded: ['a.com'] });
  expect(displayOf({ display: { enabled: true } })).toEqual({ enabled: true, excluded: [] });
  for (const message of [null, {}, { turn: 1 }, { display: { excluded: [] } }]) expect(displayOf(message)).toBeNull();
});

test('the place on a page without a height is not told', () => {
  expect(isTellable(pagePosition(0, 5000, 0))).toBe(false);
  expect(isTellable(pagePosition(0, 0, 0))).toBe(true);
  expect(isTellable(pagePosition(700, 5000, 700))).toBe(true);
});
