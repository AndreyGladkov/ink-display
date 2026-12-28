import { htmlName } from './dom';
import { parentOf } from './surface';

export const VIM_NAVIGATION_KEY = 'vimNavigation';

export type Axis = 'x' | 'y';

export interface Step {
  axis: Axis;
  sign: 1 | -1;
}

export type Edge = 'start' | 'end';

type KeyPress = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'isComposing'>;

// Matched by physical key, so the keys work in any keyboard layout.
const STEPS: Record<string, Step> = {
  KeyH: { axis: 'x', sign: -1 },
  KeyJ: { axis: 'y', sign: 1 },
  KeyK: { axis: 'y', sign: -1 },
  KeyL: { axis: 'x', sign: 1 },
};

const OVERLAP_LINES = 2;
const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']);
const SCROLLABLE_OVERFLOW = /^(auto|scroll|overlay)$/;
const PINNED_POSITIONS = new Set(['fixed', 'sticky']);
const MAX_STACKED_BARS = 4;
const PANEL_PROBES = 8;
const MIN_PANEL_HEIGHT = 1 / 4;

// Vim's gg and G: the first g waits for the second, and any other key drops it.
export class EdgeKeys {
  private awaitingG = false;

  read(key: KeyPress): Edge | 'pending' | null {
    const awaitingG = this.awaitingG;
    this.awaitingG = false;
    if (key.code !== 'KeyG' || key.ctrlKey || key.altKey || key.metaKey || key.isComposing) return null;
    if (key.shiftKey) return 'end';
    if (awaitingG) return 'start';
    this.awaitingG = true;
    return 'pending';
  }
}

export function stepFor(key: KeyPress): Step | null {
  if (key.ctrlKey || key.altKey || key.metaKey || key.shiftKey || key.isComposing) return null;
  return STEPS[key.code] ?? null;
}

// Each turn keeps the last lines of the previous screen in view, so the eye
// finds its place after the e-ink panel redraws; pinned headers and footers
// hide part of the screen and are taken out of the turn.
export function pageDistance(visible: number, covered: number, overlap: number): number {
  return Math.max(visible - covered - overlap, visible / 2);
}

export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  const name = htmlName(target);
  if (name === 'textarea' || name === 'select') return true;
  return name === 'input' && !NON_TEXT_INPUTS.has((target as HTMLInputElement).type);
}

export interface PagePosition {
  page: number;
  pages: number;
  atStart: boolean;
  atEnd: boolean;
}

// Pages are counted in the turns j makes from the top; the last turn stops at
// the end, so a partial last page still counts as one. A pixel of slack keeps
// fractional scroll offsets from making a page of their own.
export function pagePosition(offset: number, room: number, distance: number): PagePosition {
  const atStart = offset < 1;
  const atEnd = offset >= room - 1;
  const pages = room < 1 ? 1 : Math.ceil((room - 1) / distance) + 1;
  const page = atEnd ? pages : Math.min(Math.round(offset / distance) + 1, pages - 1);
  return { page, pages, atStart, atEnd };
}

// The keys turn the innermost block at the centre that can still move that
// way, as a code listing or a chat pane does, and then the blocks around it,
// so a box that reached its end never holds the reader on the page.
export function turnPage(doc: Document, step: Step): void {
  turn(doc, scrollerFor(doc, step.axis, (el) => canMove(doc, el, step)), step);
}

// The page buttons and the jumps to the ends stand for the page as a whole:
// they move the block that scrolls in place of the page, never a small box
// that happens to be at the centre.
export function turnWholePage(doc: Document, sign: 1 | -1): void {
  turn(doc, pageScroller(doc), { axis: 'y', sign });
}

export function currentPage(doc: Document): PagePosition {
  const scroller = pageScroller(doc);
  return pagePosition(scroller.scrollTop, scroller.scrollHeight - scroller.clientHeight, turnDistance(doc, scroller, 'y'));
}

export function jumpTo(doc: Document, edge: Edge): void {
  const scroller = pageScroller(doc);
  scroller.scrollTo({ top: edge === 'start' ? 0 : scroller.scrollHeight, behavior: 'instant' });
}

export function pageScroller(doc: Document): Element {
  const scroller = scrollerFor(doc, 'y', (el) => fillsViewport(doc, el));
  if (scroller !== rootOf(doc) || rootScrolls(doc)) return scroller;
  return largestPanel(doc) ?? scroller;
}

// A site holds its page still under a panel it opens, such as the comments of
// a video on YouTube: the list there may start below the centre and fill less
// than half of the screen, yet nothing else can be turned.
function largestPanel(doc: Document): Element | null {
  const view = doc.defaultView!;
  const root = rootOf(doc);
  let largest: Element | null = null;
  let height = view.innerHeight * MIN_PANEL_HEIGHT;
  for (let probe = 0; probe < PANEL_PROBES; probe++) {
    const y = ((probe + 0.5) / PANEL_PROBES) * view.innerHeight;
    for (let el = doc.elementFromPoint(view.innerWidth / 2, y); el && el !== root; el = parentOf(el)) {
      if (el === largest || !canScroll(doc, el, 'y')) continue;
      const area = visibleArea(doc, el);
      if (area.width < view.innerWidth / 2 || area.height <= height) continue;
      largest = el;
      height = area.height;
    }
  }
  return largest;
}

function rootOf(doc: Document): Element {
  return doc.scrollingElement ?? doc.documentElement;
}

// The viewport takes the overflow of the body while the root's is visible.
function rootScrolls(doc: Document): boolean {
  const root = rootOf(doc);
  if (root.scrollHeight - root.clientHeight < 1) return false;
  const view = doc.defaultView!;
  const own = view.getComputedStyle(doc.documentElement).overflowY;
  const overflow = own === 'visible' && doc.body ? view.getComputedStyle(doc.body).overflowY : own;
  return overflow !== 'hidden' && overflow !== 'clip';
}

function turn(doc: Document, scroller: Element, step: Step): void {
  const distance = turnDistance(doc, scroller, step.axis);
  scroller.scrollBy({ [step.axis === 'y' ? 'top' : 'left']: step.sign * distance, behavior: 'instant' });
}

function centreOf(doc: Document): Element | null {
  const view = doc.defaultView!;
  return doc.elementFromPoint(view.innerWidth / 2, view.innerHeight / 2);
}

function turnDistance(doc: Document, scroller: Element, axis: Axis): number {
  const view = doc.defaultView!;
  const area = visibleArea(doc, scroller);
  const overlap = OVERLAP_LINES * lineHeight(view, centreOf(doc) ?? doc.body);
  return axis === 'y'
    ? pageDistance(area.height, coveredHeight(doc, scroller, area), overlap)
    : pageDistance(area.width, 0, overlap);
}

function scrollerFor(doc: Document, axis: Axis, accepts: (el: Element) => boolean): Element {
  const root = rootOf(doc);
  for (let el = centreOf(doc); el && el !== root; el = parentOf(el)) {
    if (canScroll(doc, el, axis) && accepts(el)) return el;
  }
  return root;
}

// Right-to-left content scrolls sideways through negative offsets.
function canMove(doc: Document, el: Element, { axis, sign }: Step): boolean {
  const room = axis === 'y' ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
  const offset = axis === 'y' ? el.scrollTop : el.scrollLeft;
  const start = axis === 'x' && doc.defaultView!.getComputedStyle(el).direction === 'rtl' ? -room : 0;
  return sign > 0 ? offset < start + room - 1 : offset > start + 1;
}

function fillsViewport(doc: Document, el: Element): boolean {
  const view = doc.defaultView!;
  const area = visibleArea(doc, el);
  return area.width >= view.innerWidth / 2 && area.height >= view.innerHeight / 2;
}

// The body's overflow is the viewport's while the root's is visible: the body
// then reports overflow auto and a scroll height of its own, yet never
// scrolls itself.
function canScroll(doc: Document, el: Element, axis: Axis): boolean {
  const view = doc.defaultView!;
  if (el === doc.body && doc.documentElement) {
    const root = view.getComputedStyle(doc.documentElement);
    if (root.overflowX === 'visible' && root.overflowY === 'visible') return false;
  }
  const style = view.getComputedStyle(el);
  const overflow = axis === 'y' ? style.overflowY : style.overflowX;
  const room = axis === 'y' ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
  return room > 0 && SCROLLABLE_OVERFLOW.test(overflow);
}

function visibleArea(doc: Document, scroller: Element): DOMRect {
  const view = doc.defaultView!;
  const viewport = new DOMRect(0, 0, view.innerWidth, view.innerHeight);
  if (scroller === doc.scrollingElement) return viewport;
  const rect = scroller.getBoundingClientRect();
  const left = Math.max(rect.left, 0);
  const top = Math.max(rect.top, 0);
  const right = Math.min(rect.left + scroller.clientWidth, viewport.width);
  const bottom = Math.min(rect.top + scroller.clientHeight, viewport.height);
  return new DOMRect(left, top, right - left, bottom - top);
}

// Bars may stack, as the page buttons do over a site's own bottom bar.
function coveredHeight(doc: Document, scroller: Element, area: DOMRect): number {
  const x = area.left + area.width / 2;
  let top = area.top;
  for (let bars = 0, bar = pinnedAt(doc, scroller, x, top + 1, area); bar && bars < MAX_STACKED_BARS; bars++) {
    top = Math.max(top, bar.bottom);
    bar = pinnedAt(doc, scroller, x, top + 1, area);
  }
  let bottom = area.bottom;
  for (let bars = 0, bar = pinnedAt(doc, scroller, x, bottom - 1, area); bar && bars < MAX_STACKED_BARS; bars++) {
    bottom = Math.min(bottom, bar.top);
    bar = pinnedAt(doc, scroller, x, bottom - 1, area);
  }
  return Math.max(0, top - area.top) + Math.max(0, area.bottom - bottom);
}

function pinnedAt(doc: Document, scroller: Element, x: number, y: number, area: DOMRect): DOMRect | null {
  const view = doc.defaultView!;
  for (let el = doc.elementFromPoint(x, y); el && !el.contains(scroller); el = parentOf(el)) {
    if (!PINNED_POSITIONS.has(view.getComputedStyle(el).position)) continue;
    const rect = el.getBoundingClientRect();
    return rect.height < area.height / 2 ? rect : null;
  }
  return null;
}

function lineHeight(view: Window, el: Element): number {
  const style = view.getComputedStyle(el);
  return parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
}
