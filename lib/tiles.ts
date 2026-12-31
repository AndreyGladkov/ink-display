export type Side = 'top' | 'right' | 'bottom' | 'left';

export type Box = Pick<DOMRect, Side>;

export const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];

const OPPOSITE: Record<Side, Side> = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' };
const MAX_GAP_PX = 1;
const MIN_COVERED = 0.5;

function sharedLength(a: Box, b: Box, start: Side, end: Side): number {
  return Math.max(0, Math.min(a[end], b[end]) - Math.max(a[start], b[start]));
}

function isCovered(side: Side, box: Box, others: Box[]): boolean {
  const [start, end]: [Side, Side] = side === 'top' || side === 'bottom' ? ['left', 'right'] : ['top', 'bottom'];
  const touching = others.filter((other) => other !== box && Math.abs(other[OPPOSITE[side]] - box[side]) <= MAX_GAP_PX);
  const covered = touching.reduce((length, other) => length + sharedLength(box, other, start, end), 0);
  return covered > 0 && covered >= (box[end] - box[start]) * MIN_COVERED;
}

// Sites lay one highlight out of several blocks standing edge to edge, as
// Reddit does for the comment a link leads to and code hosts for the lines of
// a diff. Its outline runs along the sides no other block of it adjoins.
export function outerSides(box: Box, blocks: Box[]): Side[] {
  return SIDES.filter((side) => !isCovered(side, box, blocks));
}
