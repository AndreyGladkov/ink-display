import { describe, expect, it } from 'vitest';
import { type Box, outerSides, SIDES } from '../../lib/tiles';

function box(left: number, top: number, width: number, height: number): Box {
  return { left, top, right: left + width, bottom: top + height };
}

describe('outerSides', () => {
  it('leaves all sides to a block that stands alone', () => {
    const alone = box(0, 0, 100, 20);
    expect(outerSides(alone, [alone, box(0, 30, 100, 20)])).toEqual(SIDES);
  });

  it('drops the sides stacked blocks share', () => {
    const rows = [0, 1, 2].map((row) => box(0, row * 20, 100, 20));
    expect(rows.map((row) => outerSides(row, rows))).toEqual([
      ['top', 'right', 'left'],
      ['right', 'left'],
      ['right', 'bottom', 'left'],
    ]);
  });

  it('runs around the blocks of a highlighted Reddit comment', () => {
    const [nameGutter, name, bodyGutter, body, actions, actionsGutter] = [
      box(32, 160, 8, 28),
      box(40, 160, 315, 28),
      box(28, 188, 12, 88),
      box(40, 188, 315, 88),
      box(40, 276, 315, 36),
      box(28, 276, 12, 36),
    ] as const;
    const blocks = [nameGutter, name, bodyGutter, body, actions, actionsGutter];
    expect(blocks.map((block) => outerSides(block, blocks))).toEqual([
      ['top', 'left'],
      ['top', 'right'],
      ['left'],
      ['right'],
      ['right', 'bottom'],
      ['bottom', 'left'],
    ]);
  });

  it('keeps a side a neighbour adjoins only for a small part', () => {
    const wide = box(0, 0, 100, 20);
    expect(outerSides(wide, [wide, box(0, 20, 30, 20)])).toEqual(SIDES);
  });

  it('does not join blocks that touch only at a corner', () => {
    const first = box(0, 0, 100, 20);
    expect(outerSides(first, [first, box(100, 20, 100, 20)])).toEqual(SIDES);
  });
});
