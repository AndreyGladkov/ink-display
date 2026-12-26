import { pressForUser } from './activation';
import { SCRIPTED_LINK_SELECTOR } from './attributes';
import { htmlName } from './dom';
import { ForcedHover } from './hover';
import { layerParent } from './top-layer';

export const OPEN_TAB_MESSAGE = 'ink-display.open-tab';

export interface OpenTabMessage {
  type: typeof OPEN_TAB_MESSAGE;
  url: string;
}

export type HintAction = 'click' | 'tab';

type KeyPress = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'isComposing'>;
type HintKeyPress = KeyPress & Pick<KeyboardEvent, 'repeat'>;

const HINT_ALPHABET = 'sadfjklewcmpgh';
const HINTABLE_SELECTOR = [
  'a[href]',
  SCRIPTED_LINK_SELECTOR,
  'area[href]',
  'button',
  'summary',
  'select',
  'textarea',
  "input:not([type='hidden'])",
  "[contenteditable='']",
  "[contenteditable='true']",
  '[onclick]',
  "[tabindex]:not([tabindex='-1'])",
  "[aria-haspopup]:not([aria-haspopup='false'])",
  '[data-bs-toggle]',
  '[data-toggle]',
  ...['button', 'link', 'menuitem', 'option', 'tab', 'checkbox', 'radio', 'switch', 'treeitem', 'combobox'].map(
    (role) => `[role='${role}']`,
  ),
].join(',');
const TEXT_ENTRY = "textarea, select, input, [contenteditable]:not([contenteditable='false'])";
const MODIFIER_KEYS = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
  'CapsLock',
  'Fn',
]);
const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']);
const OPENABLE_PROTOCOLS = new Set(['http:', 'https:']);
export function isOpenable(url: string): boolean {
  try {
    return OPENABLE_PROTOCOLS.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

const HINT_STYLE = `
  :host { all: initial !important; position: fixed !important; inset: 0 !important; z-index: 2147483647 !important; pointer-events: none !important; overflow: visible !important; }
  span {
    position: fixed;
    padding: 0 3px;
    border: 1px solid #000;
    border-radius: 2px;
    background: #fff;
    color: #000;
    font: bold 13px/16px system-ui, sans-serif;
    text-transform: uppercase;
    white-space: nowrap;
  }
  span[hidden] { display: none; }
  b { color: #fff; background: #000; }
`;

export function hintActionFor(key: KeyPress): HintAction | null {
  if (key.code !== 'KeyF' || key.ctrlKey || key.altKey || key.metaKey || key.isComposing) return null;
  return key.shiftKey ? 'tab' : 'click';
}

// Labels are made prefix-free by replacing the first label with all its
// one-letter extensions until there are enough, so a label never has to wait
// for a key that might extend it, and labels stay as short as the count allows.
export function hintLabels(count: number, alphabet = HINT_ALPHABET): string[] {
  if (count <= 0) return [];
  const labels = [''];
  let offset = 0;
  while (labels.length - offset < count || labels.length === 1) {
    const prefix = labels[offset++]!;
    for (const letter of alphabet) labels.push(prefix + letter);
  }
  return labels.slice(offset, offset + count);
}

export function isModifierKey(code: string): boolean {
  return MODIFIER_KEYS.has(code);
}

// Matched by physical key, so the labels can be typed in any keyboard layout.
export function letterOf(code: string): string | null {
  return /^Key[A-Z]$/.test(code) ? code.slice(3).toLowerCase() : null;
}

interface Hint {
  label: string;
  target: Element;
  marker: HTMLElement;
}

export class HintMode {
  private host: HTMLElement | null = null;
  private hints: Hint[] = [];
  private typed = '';
  private action: HintAction = 'click';
  private frame = 0;
  private readonly forcedHover: ForcedHover;

  constructor(
    private readonly doc: Document,
    private readonly openTab: (url: string) => void,
  ) {
    this.forcedHover = new ForcedHover(doc);
  }

  get active(): boolean {
    return this.host !== null;
  }

  get hovering(): boolean {
    return this.forcedHover.active;
  }

  unhover(): void {
    this.forcedHover.clear();
  }

  start(action: HintAction): void {
    this.stop();
    const targets = visibleTargets(this.doc);
    if (targets.length === 0) return;
    this.action = action;
    this.host = this.doc.createElement('ink-display-hints');
    this.host.popover = 'manual';
    const root = this.host.attachShadow({ mode: 'open' });
    const style = this.doc.createElement('style');
    style.textContent = HINT_STYLE;
    root.append(style);
    const labels = hintLabels(targets.length);
    this.hints = targets.map(({ target, rect }, index) => {
      const marker = this.doc.createElement('span');
      place(marker, rect);
      root.append(marker);
      return { label: labels[index]!, target, marker };
    });
    this.render();
    layerParent(this.doc).append(this.host);
    // A popover joins the top layer, above modal dialogs whose contents get
    // labels too.
    this.host.showPopover?.();
    const view = this.doc.defaultView!;
    view.addEventListener('scroll', this.requestPlacement, true);
    view.addEventListener('resize', this.requestPlacement);
    view.addEventListener('blur', this.stop);
    view.addEventListener('pointerdown', this.stop, true);
  }

  readonly stop = (): void => {
    this.host?.remove();
    this.host = null;
    this.hints = [];
    this.typed = '';
    const view = this.doc.defaultView!;
    view.cancelAnimationFrame(this.frame);
    this.frame = 0;
    view.removeEventListener('scroll', this.requestPlacement, true);
    view.removeEventListener('resize', this.requestPlacement);
    view.removeEventListener('blur', this.stop);
    view.removeEventListener('pointerdown', this.stop, true);
  };

  // Returns whether the key was spent on the hints; any other key leaves
  // hint mode and goes on to the page and the browser. A modifier pressed on
  // its own passes through and keeps the hints, as labels shown in capitals
  // invite typing them with shift.
  handle(key: HintKeyPress): boolean {
    if (isModifierKey(key.code)) return false;
    if (key.repeat) return true;
    if (key.code === 'Escape') {
      this.stop();
      return true;
    }
    if (key.code === 'Backspace') {
      this.typed = this.typed.slice(0, -1);
      this.render();
      return true;
    }
    const letter = key.ctrlKey || key.altKey || key.metaKey || key.isComposing ? null : letterOf(key.code);
    if (!letter) {
      this.stop();
      return false;
    }
    const typed = this.typed + letter;
    const matching = this.hints.filter(({ label }) => label.startsWith(typed));
    if (matching.length === 0) return true;
    const chosen = matching.find(({ label }) => label === typed);
    if (chosen) {
      const action = this.action;
      this.stop();
      this.activate(chosen.target, action);
      return true;
    }
    this.typed = typed;
    this.render();
    return true;
  }

  // Scrolling any block, carousels included, moves the labels along with
  // their targets rather than ending hint mode.
  private readonly requestPlacement = (): void => {
    this.frame ||= this.doc.defaultView!.requestAnimationFrame(() => {
      this.frame = 0;
      for (const { target, marker } of this.hints) {
        const rect = shownRect(this.doc, target);
        marker.dataset.away = rect ? '' : 'true';
        if (rect) place(marker, rect);
      }
      this.render();
    });
  };

  private render(): void {
    for (const { label, marker } of this.hints) {
      marker.hidden = !label.startsWith(this.typed) || marker.dataset.away === 'true';
      const typedPart = this.doc.createElement('b');
      typedPart.textContent = label.slice(0, this.typed.length);
      marker.replaceChildren(...(this.typed ? [typedPart] : []), label.slice(this.typed.length));
    }
  }

  private activate(target: Element, action: HintAction): void {
    const url = action === 'tab' ? this.linkUrl(target) : null;
    if (url) {
      this.openTab(url);
      return;
    }
    if (isTextEntry(target)) {
      (target as HTMLElement).focus();
      return;
    }
    // Clicking a menu entry that opens its submenu on hover would mostly close
    // the whole menu, so a hint that reveals something only hovers; a second
    // hint on the same target reveals nothing new and clicks.
    if (this.forcedHover.hover(target)) return;
    pressForUser(() => press(target));
  }

  // SVG links keep their href in an attribute rather than a string property.
  // URL.parse would spare the try, but Chromium before 126 lacks it.
  private linkUrl(target: Element): string | null {
    const href = target.closest('a[href], area[href]')?.getAttribute('href');
    if (href == null) return null;
    try {
      const url = new URL(href, this.doc.baseURI);
      return isOpenable(url.href) ? url.href : null;
    } catch {
      return null;
    }
  }
}

interface Target {
  target: Element;
  rect: DOMRect;
}

function place(marker: HTMLElement, rect: DOMRect): void {
  marker.style.left = `${Math.max(rect.left, 0)}px`;
  marker.style.top = `${Math.max(rect.top, 0)}px`;
}

function shownRect(doc: Document, target: Element): DOMRect | null {
  const view = doc.defaultView!;
  for (const rect of boxesOf(doc, target)) {
    if (rect.right > 0 && rect.bottom > 0 && rect.left < view.innerWidth && rect.top < view.innerHeight) return rect;
  }
  return null;
}

// Script frameworks attach click handlers that no attribute reveals; the
// pointer cursor the site gives such a block is the sign left in the page. A
// block holding a control of its own is left to that control.
// Design systems hide native checkboxes and radios, or draw a box over them,
// and leave the label to be clicked; such a control is reached through it.
function visibleTargets(doc: Document): Target[] {
  const view = doc.defaultView!;
  const targets = new Map<Element, DOMRect>();
  const unseen = new Set<Element>();
  for (const control of doc.querySelectorAll(HINTABLE_SELECTOR)) {
    const rect = visibleRect(doc, view, control);
    if (rect) targets.set(control, rect);
    else unseen.add(control);
  }
  // Labels are looked up from their side: the labels property of a control
  // searches the whole document, once per control.
  for (const label of doc.querySelectorAll('label')) {
    const { control } = label as HTMLLabelElement;
    if (!control || !unseen.has(control)) continue;
    const rect = visibleRect(doc, view, label);
    if (!rect) continue;
    targets.set(label, rect);
    unseen.delete(control);
  }
  const holdingControls = ancestorsOf(targets.keys());
  for (const target of pointerBlocks(doc, view)) {
    if (targets.has(target) || holdingControls.has(target)) continue;
    const rect = visibleRect(doc, view, target);
    if (rect) targets.set(target, rect);
  }
  return [...targets]
    .sort(([a], [b]) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    .map(([target, rect]) => ({ target, rect }));
}

function ancestorsOf(elements: Iterable<Element>): Set<Element> {
  const ancestors = new Set<Element>();
  for (const el of elements) {
    for (let parent = el.parentElement; parent && !ancestors.has(parent); parent = parent.parentElement) ancestors.add(parent);
  }
  return ancestors;
}

function pointerBlocks(doc: Document, view: Window): Element[] {
  if (!doc.body) return [];
  const pointer = new Map<Element, boolean>();
  const blocks: Element[] = [];
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const el = walker.currentNode as Element;
    const isPointer = view.getComputedStyle(el).cursor === 'pointer';
    pointer.set(el, isPointer);
    if (isPointer && !pointer.get(el.parentElement!)) blocks.push(el);
  }
  return blocks;
}

// A wrapped link has a box per line; the first one the user can see, and
// that no other element covers, carries the label.
function visibleRect(doc: Document, view: Window, target: Element): DOMRect | null {
  for (const rect of boxesOf(doc, target)) {
    const left = Math.max(rect.left, 0);
    const top = Math.max(rect.top, 0);
    const right = Math.min(rect.right, view.innerWidth);
    const bottom = Math.min(rect.bottom, view.innerHeight);
    if (right - left < 1 || bottom - top < 1) continue;
    const hit = doc.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    if (hit && (target.contains(hit) || hit.closest('label')?.control === target || mapImages(doc, target).includes(hit))) {
      return rect;
    }
  }
  return null;
}

// An area has no box of its own: it is a region of each image that uses its
// map, given in pixels from the image's corner.
function boxesOf(doc: Document, target: Element): Iterable<DOMRect> {
  if (htmlName(target) !== 'area') return target.getClientRects();
  const bounds = areaBounds(target as HTMLAreaElement);
  return mapImages(doc, target).map((img) => {
    const box = img.getBoundingClientRect();
    const left = box.left + img.clientLeft;
    const top = box.top + img.clientTop;
    const [x1, y1, x2, y2] = bounds ?? [0, 0, img.clientWidth, img.clientHeight];
    return new DOMRect(left + x1, top + y1, x2 - x1, y2 - y1);
  });
}

function mapImages(doc: Document, target: Element): Element[] {
  const name = htmlName(target) === 'area' ? target.closest('map')?.name : undefined;
  if (!name) return [];
  return [...doc.images].filter((img) => img.getAttribute('usemap') === `#${name}`);
}

function areaBounds(area: HTMLAreaElement): [number, number, number, number] | null {
  const shape = area.shape.toLowerCase();
  if (shape === 'default') return null;
  const coords = area.coords.split(/[\s,]+/).filter(Boolean).map(Number).filter(Number.isFinite);
  if (shape === 'circle' || shape === 'circ') {
    const [x = 0, y = 0, r = 0] = coords;
    return [x - r, y - r, x + r, y + r];
  }
  const xs = coords.filter((_, index) => index % 2 === 0);
  const ys = coords.filter((_, index) => index % 2 === 1);
  if (xs.length === 0 || ys.length === 0) return [0, 0, 0, 0];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function isTextEntry(target: Element): boolean {
  if (!target.matches(TEXT_ENTRY)) return false;
  return htmlName(target) !== 'input' || !NON_TEXT_INPUTS.has((target as HTMLInputElement).type);
}

// Many sites act on mousedown or pointerdown rather than click, so the whole
// sequence a real click produces is dispatched.
function press(target: Element): void {
  const init = { bubbles: true, cancelable: true, composed: true, button: 0 };
  target.dispatchEvent(new PointerEvent('pointerover', init));
  target.dispatchEvent(new MouseEvent('mouseover', init));
  target.dispatchEvent(new PointerEvent('pointerdown', init));
  target.dispatchEvent(new MouseEvent('mousedown', init));
  if (target instanceof HTMLElement) target.focus({ preventScroll: true });
  target.dispatchEvent(new PointerEvent('pointerup', init));
  target.dispatchEvent(new MouseEvent('mouseup', init));
  if (target instanceof HTMLElement) target.click();
  else target.dispatchEvent(new MouseEvent('click', init));
}
