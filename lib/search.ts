import { layerParent } from './top-layer';


export type SearchKey = 'open' | 'next' | 'previous';
export type Direction = 'next' | 'previous';

type KeyPress = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'isComposing'>;
type FieldKeyPress = Pick<KeyboardEvent, 'code' | 'isComposing' | 'keyCode'>;

export interface TextPoint {
  node: number;
  offset: number;
}

export interface TextMatch {
  start: TextPoint;
  end: TextPoint;
}

const ALL_MATCHES = 'ink-display-search';
// Some browsers report the keydown that ends a composition with isComposing
// already false; keyCode 229 still marks it as the input method's.
const COMPOSITION_KEY_CODE = 229;
const SCROLLABLE_OVERFLOW = /^(auto|scroll|overlay)$/;
const CURRENT_MATCH = 'ink-display-search-current';
// Chromium takes about 45 seconds to paint a highlight of 150,000 ranges, and
// no screen shows more than a fraction of that; the matches highlighted are
// those around the current one, in document order.
const HIGHLIGHTED_AROUND = 1000;
const BAR_STYLE = `
  :host { all: initial !important; position: fixed !important; inset: auto auto 0 0 !important; margin: 0 !important; padding: 0 !important; border: 0 !important; background: transparent !important; overflow: visible !important; }
  form {
    display: flex;
    gap: 6px;
    align-items: center;
    margin: 8px;
    padding: 4px 8px;
    border: 1px solid #000;
    background: #fff;
    color: #000;
    font: 16px/20px system-ui, sans-serif;
  }
  input { width: 320px; border: 0; outline: 0; padding: 0; background: #fff; color: #000; font: inherit; }
  output:empty { display: none; }
`;

// Matched by physical key, as vim users reach for the key under their finger
// in any keyboard layout.
export function searchKeyFor(key: KeyPress): SearchKey | null {
  if (key.ctrlKey || key.altKey || key.metaKey || key.isComposing) return null;
  if (key.code === 'Slash' && !key.shiftKey) return 'open';
  if (key.code === 'KeyN') return key.shiftKey ? 'previous' : 'next';
  return null;
}

const BLOCK_BREAK = '\u0000';

// As vim's smartcase: a query typed in lower case matches any case. Texts of
// one block are read as one line, so a phrase is found across the inline
// elements that split it into several nodes; any run of white space,
// non-breaking spaces included, matches any other, as the page shows them
// all as one space.
export function findInTexts(texts: readonly string[], query: string, blocks?: readonly unknown[]): TextMatch[] {
  const caseSensitive = query !== query.toLowerCase();
  const needle = foldRun(query.replace(/\s+/g, ' '), caseSensitive);
  if (!needle) return [];
  const hay = new Haystack(caseSensitive);
  texts.forEach((text, node) => {
    if (node > 0 && (blocks ? blocks[node] !== blocks[node - 1] : true)) hay.breakBlock(node);
    hay.add(text, node);
  });
  const haystack = hay.text();
  const matches: TextMatch[] = [];
  for (let start = haystack.indexOf(needle); start !== -1; start = haystack.indexOf(needle, start + needle.length)) {
    const last = hay.pointAt(start + needle.length - 1);
    matches.push({ start: hay.pointAt(start), end: { node: last.node, offset: last.offset + 1 } });
  }
  return matches;
}

// The haystack keeps, instead of the place of every character, the places
// where its characters stop following those of the text one to one: the
// start of a text and the end of each run of white space it folds into one.
// A text of millions of characters then costs a few anchors per line.
class Haystack {
  private readonly parts: string[] = [];
  private length = 0;
  private endsInSpace = false;
  private readonly anchorAt: number[] = [];
  private readonly anchorNode: number[] = [];
  private readonly anchorOffset: number[] = [];

  constructor(private readonly caseSensitive: boolean) {}

  breakBlock(node: number): void {
    this.anchor(node, 0);
    this.push(BLOCK_BREAK);
    this.endsInSpace = false;
  }

  add(text: string, node: number): void {
    let offset = 0;
    for (const space of text.matchAll(/\s+/g)) {
      this.addWord(text.slice(offset, space.index), node, offset);
      if (!this.endsInSpace) {
        this.anchor(node, space.index);
        this.push(' ');
        this.endsInSpace = true;
      }
      offset = space.index + space[0].length;
    }
    this.addWord(text.slice(offset), node, offset);
  }

  text(): string {
    return this.parts.join('');
  }

  pointAt(at: number): TextPoint {
    let low = 0;
    let high = this.anchorAt.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.anchorAt[middle]! <= at) low = middle;
      else high = middle - 1;
    }
    return { node: this.anchorNode[low]!, offset: this.anchorOffset[low]! + at - this.anchorAt[low]! };
  }

  private addWord(word: string, node: number, offset: number): void {
    if (!word) return;
    this.anchor(node, offset);
    this.push(foldRun(word, this.caseSensitive));
    this.endsInSpace = false;
  }

  private anchor(node: number, offset: number): void {
    const last = this.anchorAt.length - 1;
    const follows =
      last >= 0 && this.anchorNode[last] === node && this.anchorOffset[last]! - this.anchorAt[last]! === offset - this.length;
    if (follows) return;
    this.anchorAt.push(this.length);
    this.anchorNode.push(node);
    this.anchorOffset.push(offset);
  }

  private push(part: string): void {
    this.parts.push(part);
    this.length += part.length;
  }
}

function foldRun(run: string, caseSensitive: boolean): string {
  if (caseSensitive) return run;
  const lower = run.toLowerCase();
  return lower.length === run.length ? lower : [...run].map((char) => fold(char)).join('');
}

// A letter whose lower case takes another length, as İ does, is kept as is,
// so every character of the text stays one character of the haystack.
function fold(char: string): string {
  const lower = char.toLowerCase();
  return lower.length === char.length ? lower : char;
}

// The match to go to from the current one, or from the first one below the
// top of the screen when there is no current match; the search wraps around.
export function nextIndex(count: number, current: number | null, firstBelowTop: number, direction: Direction): number {
  if (direction === 'next') return current === null ? firstBelowTop % count : (current + 1) % count;
  const from = current ?? firstBelowTop;
  return (from - 1 + count) % count;
}

export class PageSearch {
  private host: HTMLElement | null = null;
  private input: HTMLInputElement | null = null;
  private status: HTMLOutputElement | null = null;
  private query = '';
  private current: Range | null = null;

  constructor(
    private readonly doc: Document,
    private readonly notFound: string,
  ) {}

  get isOpen(): boolean {
    return this.host !== null;
  }

  get hasQuery(): boolean {
    return this.query !== '';
  }

  owns(event: Event): boolean {
    return this.host !== null && event.composedPath().includes(this.host);
  }

  open(): void {
    if (this.host) return;
    this.host = this.doc.createElement('ink-display-search');
    this.host.popover = 'manual';
    const root = this.host.attachShadow({ mode: 'open' });
    const style = this.doc.createElement('style');
    style.textContent = BAR_STYLE;
    const form = this.doc.createElement('form');
    this.input = this.doc.createElement('input');
    this.input.type = 'text';
    this.input.autocomplete = 'off';
    this.input.spellcheck = false;
    this.status = this.doc.createElement('output');
    form.append('/', this.input, this.status);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.submit();
    });
    this.input.addEventListener('blur', this.close);
    root.append(style, form);
    layerParent(this.doc).append(this.host);
    this.host.showPopover?.();
    this.input.focus();
  }

  readonly close = (): void => {
    this.input?.removeEventListener('blur', this.close);
    this.host?.remove();
    this.host = null;
    this.input = null;
    this.status = null;
  };

  // Enter in the field is handled here: the keydown is stopped before it
  // reaches the field, so that the page's own shortcuts never see typing.
  // Keys an input method uses to commit or cancel text stay with the field.
  handleKey(key: FieldKeyPress): boolean {
    if (key.isComposing || key.keyCode === COMPOSITION_KEY_CODE) return false;
    if (key.code === 'Escape') {
      this.close();
      return true;
    }
    if (key.code === 'Enter' || key.code === 'NumpadEnter') {
      this.submit();
      return true;
    }
    return false;
  }

  // Ranges are made only for the matches highlighted: a page of millions of
  // characters holds tens of thousands of matches of a short word.
  go(direction: Direction): boolean {
    const texts = shownTexts(this.doc);
    const matches = findInTexts(
      texts.map(({ node }) => node.data),
      this.query,
      texts.map(({ block }) => block),
    );
    if (matches.length === 0) {
      this.clear();
      return false;
    }
    const rangeOf = ({ start, end }: TextMatch): Range => {
      const range = this.doc.createRange();
      range.setStart(texts[start.node]!.node, start.offset);
      range.setEnd(texts[end.node]!.node, end.offset);
      return range;
    };
    const found = this.current ? matches.findIndex(({ start }) => this.isCurrent(texts[start.node]!.node, start.offset)) : -1;
    const current = found === -1 ? null : found;
    const below = current === null ? firstBelow(matches.length, (i) => rangeOf(matches[i]!).getBoundingClientRect().bottom) : 0;
    const index = nextIndex(matches.length, current, below, direction);
    this.current = rangeOf(matches[index]!);
    const around = matches.slice(Math.max(0, index - HIGHLIGHTED_AROUND), index + HIGHLIGHTED_AROUND + 1).map(rangeOf);
    this.highlight(around, this.current);
    centre(this.doc, this.current);
    return true;
  }

  private isCurrent(node: Text, offset: number): boolean {
    return this.current!.startContainer === node && this.current!.startOffset === offset;
  }

  clear(): void {
    this.current = null;
    const highlights = this.highlights();
    highlights?.delete(ALL_MATCHES);
    highlights?.delete(CURRENT_MATCH);
  }

  get highlighted(): boolean {
    return this.current !== null;
  }

  private submit(): void {
    const query = this.input?.value || this.query;
    if (!query) {
      this.close();
      return;
    }
    this.query = query;
    this.current = null;
    if (this.go('next')) this.close();
    else if (this.status) this.status.textContent = this.notFound;
  }

  private highlight(ranges: Range[], current: Range): void {
    const highlights = this.highlights();
    if (!highlights) {
      this.doc.getSelection()?.removeAllRanges();
      this.doc.getSelection()?.addRange(current);
      return;
    }
    highlights.set(ALL_MATCHES, new Highlight(...ranges));
    highlights.set(CURRENT_MATCH, new Highlight(current));
  }

  private highlights(): HighlightRegistry | null {
    return typeof Highlight === 'function' && 'highlights' in CSS ? CSS.highlights : null;
  }
}

interface ShownText {
  node: Text;
  block: Element;
}

// White space between words often stands in a node of its own, so such nodes
// are kept; the block each text flows in tells where a line of text ends.
function shownTexts(doc: Document): ShownText[] {
  if (!doc.body) return [];
  const view = doc.defaultView!;
  const shown = new Map<Element, boolean>();
  const blocks = new Map<Element, Element>();
  const blockOf = (el: Element): Element => {
    let block = blocks.get(el);
    if (!block) {
      const display = view.getComputedStyle(el).display;
      const parent = el.parentElement;
      block = (display === 'inline' || display === 'contents') && parent ? blockOf(parent) : el;
      blocks.set(el, block);
    }
    return block;
  };
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const texts: ShownText[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const parent = node.parentElement;
    if (!parent) continue;
    let isShown = shown.get(parent);
    if (isShown === undefined) {
      isShown = parent.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && parent.getClientRects().length > 0;
      shown.set(parent, isShown);
    }
    if (isShown) texts.push({ node, block: blockOf(parent) });
  }
  return texts;
}

// The match is centred rather than its element, which may be taller than the
// screen, like the one <pre> of a plain text file.
function centre(doc: Document, range: Range): void {
  const view = doc.defaultView!;
  const page = doc.scrollingElement ?? doc.documentElement;
  for (let el = range.startContainer.parentElement; el && el !== page; el = el.parentElement) {
    if (!canScroll(view, el)) continue;
    const box = el.getBoundingClientRect();
    scrollToCentre(el, range.getBoundingClientRect(), {
      left: box.left + el.clientLeft,
      top: box.top + el.clientTop,
      width: el.clientWidth,
      height: el.clientHeight,
    });
  }
  scrollToCentre(view, range.getBoundingClientRect(), { left: 0, top: 0, width: view.innerWidth, height: view.innerHeight });
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function centringOffset(target: Box, box: Box): { left: number; top: number } {
  const top = target.top + target.height / 2 - (box.top + box.height / 2);
  const right = target.left + target.width;
  const shown = target.left >= box.left && right <= box.left + box.width;
  const left = shown ? 0 : target.left + target.width / 2 - (box.left + box.width / 2);
  return { left, top };
}

function scrollToCentre(scroller: Element | Window, target: DOMRect, box: Box): void {
  scroller.scrollBy({ ...centringOffset(target, box), behavior: 'instant' });
}

function canScroll(view: Window, el: Element): boolean {
  const style = view.getComputedStyle(el);
  const vertical = el.scrollHeight > el.clientHeight && SCROLLABLE_OVERFLOW.test(style.overflowY);
  const horizontal = el.scrollWidth > el.clientWidth && SCROLLABLE_OVERFLOW.test(style.overflowX);
  return vertical || horizontal;
}

// The first of the matches, in document order, whose bottom is below the top
// of the screen, or the first match when all lie above. Document order runs
// down the page, so the matches above the screen are not measured one by one.
export function firstBelow(count: number, bottomOf: (index: number) => number): number {
  let low = 0;
  let high = count;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (bottomOf(middle) > 0) high = middle;
    else low = middle + 1;
  }
  return low === count ? 0 : low;
}
