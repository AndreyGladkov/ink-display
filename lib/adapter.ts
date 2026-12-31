import {
  ALL_MARK_ATTRS,
  BACKDROP_ATTR,
  DROP_SHADOW_ATTR,
  FIX_ATTR,
  FRAME_ATTR,
  GRADIENT_ATTR,
  HOVER_ATTR,
  ICON_ATTR,
  LAYER_ATTR,
  LINK_ATTR,
  MEDIA_ATTR,
  MONOCHROME_ATTR,
  OPAQUE_ATTR,
  type PageTone,
  PAPER_ATTR,
  PHOTO_ATTR,
  MASK_ATTR,
  BORDER_ATTR,
  STILL_ATTR,
  ROOT_ATTR,
  SCAN_ATTRS,
  SCRIPTED_LINK_SELECTOR,
  SHADOW_ATTR,
  SITE_FILTER_PROPERTY,
  TINT_ATTR,
} from './attributes';
import { channelDistance, chroma, composite, displayedGray, isDark, isWarm, pureToneFix, type Rgba, type Tone, toneFix } from './color';
import { isPressedForUser } from './activation';
import { createColorResolver } from './color-resolver';
import {
  closestAcross,
  ComponentWalker,
  componentRootOf,
  containsAcross,
  flatParentOf,
  isCustom,
  isShadowRoot,
  parentOf,
  shadowRootOf,
} from './shadow';
import { shadowStyle } from './shadow-style';
import {
  backgroundUrls,
  colorAlpha,
  gradientColors,
  hasDropShadow,
  hasUrlImage,
  isGradientOnly,
  isJpegSource,
  isMasked,
  isSvgSource,
  shadowTreatment,
  withoutDropShadows,
} from './css-values';
import { htmlName } from './dom';
import { fullScanGap, type SliceLimits, Slicer } from './slice';
import { BACKDROPS, isMediaSized, SurfaceReader, viewportSize } from './surface';
import { outerSides, type Side, SIDES } from './tiles';

export interface Adapter {
  enable(): void;
  disable(): void;
  setMonochrome(monochrome: boolean): void;
  isAlive(): boolean;
}

type Tree = Document | ShadowRoot;

interface MovingElement {
  el: Element;
  withPseudo: boolean;
}

interface Inspection {
  el: Element;
  marks: [string, string][];
  siteFilter: string;
  hasText: boolean;
  tile: Tile | null;
}

interface Tile {
  color: string;
  frame: string;
  borders: string[];
}

interface UserInput {
  type: string;
  time: number;
  target: Element | null;
  anywhere: boolean;
}

interface Surface {
  inverted: boolean;
  media: boolean;
  paper: boolean;
  fromDark: boolean;
  tint: boolean;
  warm: boolean;
  onTint: boolean;
  standsOut: boolean;
  seamless: boolean;
}

const PAPER_LEVEL = 254.5;
const SAME_SURFACE_LEVELS = 24;
const FAINT_LEVEL = 240;
const MIN_TINT_CHROMA = 10;
const CANVAS_STYLE_SETTLE_MS = 300;
const NEAR_MARGIN = '100%';
const PROBE_STEP = 48;
const EDGE_PROBE = 2;
const BACKFILL_LIMITS: SliceLimits = { slice: 25, chunk: 5, minSize: 50, maxSize: 2000 };
const TONE_SAMPLES = [
  [0.5, 0.5],
  [0.25, 0.25],
  [0.75, 0.25],
  [0.25, 0.75],
  [0.75, 0.75],
] as const;
const USER_PLAY_WINDOW_MS = 5000;
const USER_INPUT_EVENTS = ['pointerdown', 'pointercancel', 'click', 'keydown'];
const MEDIA_KEYS = new Set(['MediaPlayPause', 'MediaPlay']);
const OWN_UI_PREFIX = 'ink-display-';
const HURRIED_RATE = 1e6;
const TOP_LAYER_HOSTS = 'dialog, [popover]';
const SHOWN_TOP_LAYER = ':is(:modal, :popover-open)';
const SPLIT_LAYER = 'split';
const LAYER_PART = 'part';
const STYLE_SOURCE_ATTRS = ['media', 'disabled', 'rel'];
const PLAYER_AREA_RATIO = 4;
// Sites hide a native control beneath a custom one with an opacity just above
// zero, such as 0.0001, rather than zero itself; fixing its text would make it
// opaque and show it over the custom one.
const MIN_SHOWN_OPACITY = 0.1;
const SKIPPED_TAGS = new Set(['head', 'script', 'style', 'noscript', 'template']);
const TEXT_CONTROLS = new Set(['input', 'textarea', 'select']);
const MEDIA_TAGS = new Set(['video', 'canvas', 'iframe', 'embed', 'object']);
const SVG_SHAPES = 'path, circle, rect, ellipse, line, polyline, polygon, use, text';
const SVG_DEFINITIONS = 'defs, clipPath, mask, symbol';
const SVG_UNREADABLE = 'use, image, foreignObject';
const SVG_PAINT_PROPERTIES = new Set(['fill', 'stroke', 'color']);
const MAX_ICON_SIZE = 64;
const PICTURES = 'img, video, canvas, iframe, embed, object';
const DRAWN = `svg, slot, ${PICTURES}`;
const EMPTY_CONTENT = new Set(['none', 'normal', '""']);
const FROM_DARK = 'dark';
const DOTTED_FRAME = 'dotted';
const SOLID_FRAME = 'solid';
const UNFRAMED = 'none';
const MAX_JOINED_TILES = 400;
const HIDDEN_BORDERS = new Set(['none', 'hidden']);
const FLAT_SURFACE: Omit<Surface, 'inverted'> = {
  media: false,
  paper: false,
  fromDark: false,
  tint: false,
  warm: false,
  onTint: false,
  standsOut: false,
  seamless: false,
};
const WARM = 'warm';
const BACKGROUND_ICON = 'background';
const LINK_COLOUR_DISTANCE = 48;
const NAVIGATION_SELECTOR = "nav, header, footer, [role='navigation'], [role='menu'], [role='menubar'], [role='tablist']";
const CLICKABLE_SELECTOR = [
  'a[href]',
  SCRIPTED_LINK_SELECTOR,
  'button',
  'summary',
  'select',
  'label[for]',
  "input:is([type='button'], [type='submit'], [type='reset'], [type='checkbox'], [type='radio'])",
  "[role='button']",
  "[role='link']",
  "[role='menuitem']",
  "[role='option']",
  "[role='tab']",
].join(',');
const MARK_SELECTOR = ALL_MARK_ATTRS.map((attr) => `[${attr}]`).join(',');
const STATE_ATTRS = [
  'disabled',
  'checked',
  'selected',
  'aria-selected',
  'aria-expanded',
  'aria-pressed',
  'aria-checked',
  'aria-current',
  'data-state',
];
const LOOK_ATTRS = ['class', 'hidden', 'open', 'data-theme', 'data-color-mode', 'data-color-scheme', 'data-bs-theme', ...STATE_ATTRS];
const OWN_LOOK_ATTRS = ['style', 'src', 'srcset'];
const OBSERVED: MutationObserverInit = {
  childList: true,
  subtree: true,
  characterData: true,
  attributes: true,
  attributeFilter: [...new Set([...LOOK_ATTRS, ...OWN_LOOK_ATTRS, ...STYLE_SOURCE_ATTRS])],
};
const FIRST_UPGRADE_CHECK_MS = 100;
const LAST_UPGRADE_CHECK_MS = 30_000;

interface InputScheduling {
  scheduling?: { isInputPending?(): boolean };
}

// Only Chromium tells whether input waits; elsewhere a slice runs to its end.
function isInputPending(): boolean {
  return (navigator as InputScheduling).scheduling?.isInputPending?.() ?? false;
}

function isWrittenText(node: Node): boolean {
  return node.nodeType === Node.TEXT_NODE && /\S/.test(node.nodeValue ?? '');
}

function hasOwnText(el: Element): boolean {
  if (TEXT_CONTROLS.has(htmlName(el))) return true;
  for (const node of renderedNodes(el)) {
    if (isWrittenText(node)) return true;
  }
  return false;
}

// A component shows its shadow tree, and its own text shows in the slot that
// takes it, in the colour of the slot.
function renderedNodes(el: Element): Iterable<Node> {
  if (htmlName(el) === 'slot') {
    const assigned = (el as HTMLSlotElement).assignedNodes();
    if (assigned.length > 0) return assigned;
  }
  return (componentRootOf(el) ?? el).childNodes;
}

function isTranslucent(style: CSSStyleDeclaration): boolean {
  return Number(style.opacity) < 1;
}

function hasTransition(style: CSSStyleDeclaration): boolean {
  return /[1-9]/.test(style.transitionDuration + style.transitionDelay);
}

function transitionTarget(animation: Animation): Element | null {
  return animation instanceof CSSTransition ? ((animation.effect as KeyframeEffect | null)?.target ?? null) : null;
}

function shownBorderSides(style: CSSStyleDeclaration): string[] {
  return SIDES.filter(
    (side) =>
      !HIDDEN_BORDERS.has(style.getPropertyValue(`border-${side}-style`)) &&
      parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0 &&
      colorAlpha(style.getPropertyValue(`border-${side}-color`)) > 0,
  );
}

// A block drawn with a border of its own keeps that border, blackened, rather
// than a second frame; a button keeps its frame even where its paint was too
// faint to tint, unless it was painted exactly as what lies beneath it.
function frameOf(el: Element, borders: string[], surface: Surface, shadow: string | null): string | null {
  if (borders.length === SIDES.length) return null;
  if (shadow === 'ring') return null;
  if (!surface.standsOut && !(surface.paper && !surface.seamless && el.matches(CLICKABLE_SELECTOR))) return null;
  return closestAcross(el, CLICKABLE_SELECTOR) ? SOLID_FRAME : DOTTED_FRAME;
}

function frameOfTile({ frame, borders }: Tile, sides: Side[]): string {
  if (sides.length === SIDES.length) return frame;
  return sides.filter((side) => !borders.includes(side)).join(' ') || UNFRAMED;
}

function liesWithin(inner: DOMRect, outer: DOMRect): boolean {
  return (
    inner.width > 0 &&
    inner.height > 0 &&
    inner.left >= outer.left - 1 &&
    inner.top >= outer.top - 1 &&
    inner.right <= outer.right + 1 &&
    inner.bottom <= outer.bottom + 1
  );
}

// The icons a player shows by turns, such as play and pause, lie one hidden
// where the other shows.
function shownBoxOf(el: Element): DOMRect {
  for (let node: Element | null = el; node; node = parentOf(node)) {
    const box = node.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) return box;
  }
  return el.getBoundingClientRect();
}

function overlap(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function isShown(el: Element): boolean {
  return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
}

function outermostSvg(el: Element): Element {
  let svg = el;
  for (let owner = (svg as SVGElement).ownerSVGElement; owner; owner = owner.ownerSVGElement) svg = owner;
  return svg;
}

function areaOf(el: Element): number {
  const { width, height } = el.getBoundingClientRect();
  return width * height;
}

function isTextClipped(style: CSSStyleDeclaration): boolean {
  return style.backgroundClip === 'text' || style.webkitBackgroundClip === 'text';
}

function isPaintedForIcon(el: Element): boolean {
  return el.getAttribute(ICON_ATTR)?.startsWith('on-') ?? false;
}

// The player is the smallest block holding both the focus and the video; one
// much larger than the video is the page around it rather than its controls.
function isWithinPlayer(target: Element, video: Element): boolean {
  const { width, height } = video.getBoundingClientRect();
  for (let node: Element | null = target; node; node = parentOf(node)) {
    if (!containsAcross(node, video)) continue;
    const box = node.getBoundingClientRect();
    return box.width * box.height <= PLAYER_AREA_RATIO * width * height;
  }
  return false;
}

// The blocks around a video that may lie over it. A video hidden or taken out
// has no size left, and the smallest block around it stands in for it.
function playerAround(start: Element): Element {
  let player = start;
  let size = 0;
  for (let node: Element | null = start; node && node !== node.ownerDocument.body; node = parentOf(node)) {
    const area = areaOf(node);
    if (size > 0 && area > PLAYER_AREA_RATIO * size) break;
    size ||= area;
    player = node;
  }
  return player;
}

function containsText(node: Node): boolean {
  if (node.nodeType === Node.TEXT_NODE) return /\S/.test(node.nodeValue ?? '');
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const walker = node.ownerDocument!.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (/\S/.test(walker.currentNode.nodeValue ?? '')) return true;
  }
  return false;
}

function hasTextBeside(el: Element): boolean {
  for (let node = el.parentNode?.firstChild; node; node = node.nextSibling) {
    if (node !== el && containsText(node)) return true;
  }
  return false;
}

function isStylesheetLink(el: Element): el is HTMLLinkElement {
  return htmlName(el) === 'link' && /\bstylesheet\b/i.test(el.getAttribute('rel') ?? '');
}

function isStyleSource(el: Element): boolean {
  return htmlName(el) === 'style' || isStylesheetLink(el);
}

function holdsVideo(el: Element): boolean {
  return htmlName(el) === 'video' || el.querySelector('video') !== null;
}

function isOwnUi(el: Element): boolean {
  return el.localName.startsWith(OWN_UI_PREFIX);
}

// The shapes of an SVG take their colours with the SVG, which is scanned as
// a whole.
function isScannedKind(el: Element): boolean {
  return !SKIPPED_TAGS.has(htmlName(el)) && !(el as SVGElement).ownerSVGElement && !isOwnUi(el);
}

// An element scheduled on its own, as one a script adds, is held to what a
// walk from above takes in, which never enters the head.
function isScanned(el: Element): boolean {
  return isScannedKind(el) && !el.closest('head');
}

// Pinned bars hug the edges of the screen, often thinner than the step.
function probes(length: number): number[] {
  const inner = Array.from({ length: Math.ceil(length / PROBE_STEP) }, (_, i) => (i + 0.5) * PROBE_STEP);
  return [EDGE_PROBE, ...inner.filter((at) => at < length - EDGE_PROBE), length - EDGE_PROBE];
}

function isFromOwnUi(event: Event): boolean {
  return event.composedPath().some((node) => node instanceof Element && isOwnUi(node));
}

function setSiteFilter(el: Element, filter: string): void {
  const style = (el as HTMLElement).style;
  if (!style || style.getPropertyValue(SITE_FILTER_PROPERTY) === filter) return;
  if (filter) style.setProperty(SITE_FILTER_PROPERTY, filter);
  else removeSiteFilter(el);
}

function removeSiteFilter(el: Element): void {
  const style = (el as HTMLElement).style;
  if (!style?.getPropertyValue(SITE_FILTER_PROPERTY)) return;
  style.removeProperty(SITE_FILTER_PROPERTY);
  if (el.getAttribute('style') === '') el.removeAttribute('style');
}

export function createAdapter(doc: Document, documentStyle: string, isAlive: () => boolean = () => true): Adapter {
  return new PageAdapter(doc, documentStyle, isAlive);
}

class PageAdapter implements Adapter {
  private enabled = false;
  private monochrome = false;
  private tone: PageTone = 'light';
  private readonly view: Window;
  private readonly surfaces: SurfaceReader;
  private readonly changedTexts = new Set<Element>();
  private readonly changedIcons = new Set<Element>();
  private readonly nearObserver: IntersectionObserver;
  private readonly far = new Set<Element>();
  private backfilled = new WeakSet<Element>();
  private farRoot: Element | null = null;
  private farWalker: ComponentWalker | null = null;
  private backfillCallback = 0;
  private putOffInScan = false;
  private readonly backfillSlicer = new Slicer(BACKFILL_LIMITS);
  private readonly mutationObserver: MutationObserver;
  private readonly systemTheme: MediaQueryList;
  private readonly pending = new Map<Element, boolean>();
  private readonly originalBackgrounds = new WeakMap<Element, string>();
  private readonly originalColors = new WeakMap<Element, string>();
  private readonly looks = new WeakMap<Element, string>();
  private readonly seenVideos = new WeakSet<HTMLVideoElement>();
  private readonly surfaceStates = new Map<Element, Surface>();
  private readonly fixedInLayers = new Map<Element, Element[]>();
  private readonly videosInTrees = new Map<Tree, Element[]>();
  private readonly tiles = new Map<Element, Tile>();
  private readonly shadowSheet = new CSSStyleSheet();
  private shadowSheetState = '';
  private watchedTrees = new WeakSet<ShadowRoot>();
  private watching = new AbortController();
  private readonly awaitingUpgrade = new Set<Element>();
  private upgradeCheckWait = FIRST_UPGRADE_CHECK_MS;
  private upgradeTimer = 0;
  private readonly movingTrees = new Set<Tree>();
  private unstyledTrees: ShadowRoot[] = [];
  private unstyledBlocks: Element[] = [];
  private readonly styledBlocks = new WeakSet<Element>();
  private scanned = new Set<Element>();
  private frame = 0;
  private transitionFrame = 0;
  private readonly endingTransitions = new Map<Element, number>();
  private finishRound = 0;
  private fullScanTimer = 0;
  private canvasStyleTimer = 0;
  private nextFullScan = -Infinity;
  private userInput: UserInput | null = null;
  // After the user has played a video, later plays arrive without fresh input:
  // buffering, pre-rolls, playlists and hardware media keys.
  private userPlayedVideo = false;
  private hovered: Element | null = null;

  constructor(
    private readonly doc: Document,
    private readonly documentStyle: string,
    readonly isAlive: () => boolean,
  ) {
    this.view = doc.defaultView!;
    this.surfaces = new SurfaceReader(this.view, createColorResolver(), (el) =>
      el.hasAttribute(PAPER_ATTR) ? this.originalBackgrounds.get(el) : undefined,
    );
    // The document as root takes the margin around the frame's own viewport:
    // the implicit root, the top viewport, takes no margin across origins and
    // clips a frame's content to what the frame shows.
    this.nearObserver = new IntersectionObserver((entries) => this.scanNearing(entries), {
      root: doc,
      rootMargin: NEAR_MARGIN,
    });
    this.mutationObserver = new MutationObserver((records) => this.onMutations(records));
    this.systemTheme = this.view.matchMedia('(prefers-color-scheme: dark)');
  }

  enable(): void {
    if (this.enabled) return;
    this.enabled = true;
    if (this.doc.body) this.tone = this.detectTone();
    this.markRoot();
    this.watching = new AbortController();
    this.watchedTrees = new WeakSet();
    this.backfilled = new WeakSet();
    this.mutationObserver.observe(this.doc, OBSERVED);
    this.view.addEventListener('transitionrun', this.onTransitionRun, true);
    this.view.addEventListener('transitionend', this.onTransitionEnd, true);
    this.view.addEventListener('transitioncancel', this.onTransitionEnd, true);
    this.doc.addEventListener('play', this.pauseAutoplay, true);
    this.doc.addEventListener('load', this.onResourceLoad, true);
    this.doc.addEventListener('mouseover', this.onPointerOver, true);
    this.doc.addEventListener('mouseout', this.onPointerOut, true);
    this.doc.addEventListener('focusin', this.onFocusChange, true);
    this.doc.addEventListener('focusout', this.onFocusChange, true);
    for (const type of USER_INPUT_EVENTS) this.view.addEventListener(type, this.recordUserInput, true);
    this.doc.addEventListener('DOMContentLoaded', this.requestFullScan);
    this.view.addEventListener('load', this.requestFullScan);
    // A site following the system theme recolours itself through its
    // stylesheet, which no mutation reports; macOS switches the theme by the
    // time of day under a page left open.
    this.systemTheme.addEventListener('change', this.requestFullScan);
    this.requestFullScan();
  }

  disable(): void {
    if (!this.enabled) return;
    this.detach();
    this.unmark(this.doc);
    this.doc.documentElement?.removeAttribute(ROOT_ATTR);
    this.doc.documentElement?.removeAttribute(MONOCHROME_ATTR);
  }

  private unmark(tree: Tree): void {
    for (const el of tree.querySelectorAll(MARK_SELECTOR)) {
      for (const attr of ALL_MARK_ATTRS) el.removeAttribute(attr);
      removeSiteFilter(el);
    }
    for (const el of tree.querySelectorAll('*')) {
      const shadow = isOwnUi(el) ? null : componentRootOf(el);
      if (shadow) this.unmark(shadow);
    }
  }

  setMonochrome(monochrome: boolean): void {
    if (monochrome === this.monochrome) return;
    this.monochrome = monochrome;
    this.backfilled = new WeakSet();
    if (!this.isRunning()) return;
    this.markRoot();
    this.requestFullScan();
  }

  // A content script outlives a reload or update of its extension and keeps
  // reacting to the page; a stale copy that marks the page again would undo
  // the new copy turning the adaptation off, so it stops without touching
  // the page and leaves the marks to the new copy.
  private isRunning(): boolean {
    if (!this.enabled) return false;
    if (this.isAlive()) return true;
    this.detach();
    return false;
  }

  private detach(): void {
    this.enabled = false;
    this.shadowSheet.replaceSync('');
    this.shadowSheetState = '';
    this.watching.abort();
    this.awaitingUpgrade.clear();
    this.tiles.clear();
    this.view.clearTimeout(this.upgradeTimer);
    this.upgradeTimer = 0;
    this.movingTrees.clear();
    this.mutationObserver.disconnect();
    this.changedTexts.clear();
    this.changedIcons.clear();
    this.nearObserver.disconnect();
    this.far.clear();
    this.farRoot = null;
    this.farWalker = null;
    this.view.cancelIdleCallback(this.backfillCallback);
    this.backfillCallback = 0;
    this.view.cancelAnimationFrame(this.frame);
    this.view.cancelAnimationFrame(this.transitionFrame);
    this.transitionFrame = 0;
    this.view.clearTimeout(this.fullScanTimer);
    this.view.clearTimeout(this.canvasStyleTimer);
    this.frame = 0;
    this.fullScanTimer = 0;
    this.pending.clear();
    this.view.removeEventListener('transitionrun', this.onTransitionRun, true);
    this.view.removeEventListener('transitionend', this.onTransitionEnd, true);
    this.view.removeEventListener('transitioncancel', this.onTransitionEnd, true);
    this.doc.removeEventListener('play', this.pauseAutoplay, true);
    this.doc.removeEventListener('load', this.onResourceLoad, true);
    this.doc.removeEventListener('mouseover', this.onPointerOver, true);
    this.doc.removeEventListener('mouseout', this.onPointerOut, true);
    this.doc.removeEventListener('focusin', this.onFocusChange, true);
    this.doc.removeEventListener('focusout', this.onFocusChange, true);
    this.hovered = null;
    for (const type of USER_INPUT_EVENTS) this.view.removeEventListener(type, this.recordUserInput, true);
    this.doc.removeEventListener('DOMContentLoaded', this.requestFullScan);
    this.view.removeEventListener('load', this.requestFullScan);
    this.systemTheme.removeEventListener('change', this.requestFullScan);
  }

  private markRoot(): void {
    const root = this.doc.documentElement;
    root?.setAttribute(ROOT_ATTR, this.tone);
    root?.toggleAttribute(MONOCHROME_ATTR, this.monochrome);
    this.styleShadowTrees();
  }

  // Setting the sheet anew restyles every shadow tree of the page.
  private styleShadowTrees(): void {
    const state = `${this.tone}|${this.monochrome}`;
    if (state === this.shadowSheetState) return;
    this.shadowSheetState = state;
    this.shadowSheet.replaceSync(shadowStyle(this.documentStyle, this.tone, this.monochrome));
  }

  private readonly requestFullScan = (): void => {
    if (!this.isRunning() || this.fullScanTimer) return;
    const wait = Math.max(0, this.nextFullScan - performance.now());
    this.fullScanTimer = this.view.setTimeout(() => {
      this.fullScanTimer = 0;
      this.nextFullScan = performance.now() + fullScanGap(0);
      if (this.doc.documentElement) this.schedule(this.doc.documentElement, true);
    }, wait);
  };

  private schedule(el: Element, deep: boolean): void {
    if (!this.isRunning()) return;
    this.pending.set(el, deep || (this.pending.get(el) ?? false));
    this.frame ||= this.view.requestAnimationFrame(this.flush);
  }

  private readonly flush = (): void => {
    this.frame = 0;
    if (!this.isRunning()) return;
    const root = this.doc.documentElement;
    const isFullScan = !!root && this.pending.get(root) === true;
    const started = performance.now();
    this.scanPending();
    const ended = performance.now();
    if (isFullScan) this.nextFullScan = ended + fullScanGap(ended - started);
  };

  private scanPending(): void {
    const entries = [...this.pending].filter(([el]) => el.isConnected);
    this.pending.clear();
    const texts = [...this.changedTexts].filter((el) => el.isConnected);
    this.changedTexts.clear();
    const icons = [...this.changedIcons].filter((el) => el.isConnected);
    this.changedIcons.clear();
    const deepRoots = new Set(entries.filter(([, deep]) => deep).map(([el]) => el));
    const roots = entries.filter(([el]) => !this.isInside(el, deepRoots));
    const root = this.doc.documentElement;
    if (!root?.hasAttribute(ROOT_ATTR) || roots.some(([el, deep]) => deep && (el === root || el === this.doc.body))) {
      const previous = this.tone;
      this.tone = this.detectTone();
      this.markRoot();
      if (root && this.tone !== previous) {
        this.backfilled = new WeakSet();
        return this.scan(root, true);
      }
    }
    this.scanAll(roots);
    this.fixText(texts);
    if (icons.length > 0) {
      this.resetSurfaces([]);
      this.markLostIcons(icons);
    }
  }

  private isInside(el: Element, roots: Set<Element>): boolean {
    for (let node = parentOf(el); node; node = parentOf(node)) {
      if (roots.has(node)) return true;
    }
    return false;
  }

  private scan(root: Element, deep: boolean): void {
    this.scanAll([[root, deep]]);
  }

  // The roots of a frame are scanned together: every scan brings the style of
  // the whole document up to date, which costs as much for one element as for
  // all of them.
  private scanAll(roots: [Element, boolean][]): void {
    if (roots.some(([root, deep]) => deep && root === this.doc.documentElement)) this.farWalker = null;
    this.putOffInScan = false;
    const elements = roots.flatMap(([root, deep]) => (deep ? this.collect(root) : [root]));
    for (const [root, deep] of roots) {
      const shadow = deep ? null : componentRootOf(root);
      if (shadow) this.reachComponent(root, shadow);
    }
    this.styleReachedTrees();
    const shallowLooks = roots.filter(([, deep]) => !deep).map(([root]) => [root, this.lookOf(root)] as const);
    this.scanElements(elements);
    if (this.putOffInScan) this.scanShownFromFar();
    for (const [root, look] of shallowLooks) {
      if (this.lookOf(root) !== look) this.schedule(htmlName(root) === 'video' ? playerAround(root) : root, true);
    }
  }

  // A far block may hold a box that shows on the screen all the same: one
  // pinned to the viewport, such as a cookie notice a site keeps in its
  // footer. Neither the block's place nor the observer of its nearing tells
  // of it, so such boxes are looked for where they show, before the frame is
  // painted.
  private scanShownFromFar(): void {
    const { innerWidth, innerHeight } = this.view;
    const shown = new Set<Element>();
    for (const y of probes(innerHeight)) {
      for (const x of probes(innerWidth)) {
        for (const el of this.doc.elementsFromPoint(x, y)) {
          if (!this.looks.has(el) && isScanned(el)) shown.add(el);
        }
      }
    }
    const roots = [...shown].filter((el) => !this.isInside(el, shown));
    if (roots.length === 0) return;
    const elements = roots.flatMap((root) => this.collect(root));
    this.styleReachedTrees();
    this.scanElements(elements);
  }

  private scanElements(elements: Element[]): void {
    const moving = this.movingAmong(elements);
    const held = this.holdStill(elements, moving);
    for (const el of elements) {
      for (const attr of SCAN_ATTRS) el.removeAttribute(attr);
    }
    this.finishTransitions(moving);
    this.resetSurfaces(elements);
    const inspections = elements.map((el) => this.inspect(el));
    const tileFrames = this.joinTiles(inspections);
    this.resetSurfaces([]);
    for (const { el, marks, siteFilter } of inspections) {
      for (const [attr, value] of marks) el.setAttribute(attr, value);
      setSiteFilter(el, siteFilter);
      if (htmlName(el) === 'video') this.pauseIfAutoplaying(el as HTMLVideoElement);
    }
    for (const [el, frame] of tileFrames) {
      if (!frame) el.removeAttribute(FRAME_ATTR);
      else if (el.getAttribute(FRAME_ATTR) !== frame) el.setAttribute(FRAME_ATTR, frame);
    }
    this.fixTextAmong(
      inspections.filter(({ hasText }) => hasText).map(({ el }) => el),
      moving,
    );
    this.markLostIcons(elements.filter(({ localName }) => localName === 'svg'));
    this.letGo(held, moving);
  }

  // Taking the marks off and putting them back would start a transition on
  // every element the site gives one, thousands on a large page, each to be
  // finished afterwards; so the elements are held still meanwhile and let go
  // once their style is computed with the marks back. Those whose transition
  // is ending are left out: their end event is only sent at the next frame,
  // and turning their transitions off would cancel it. So are the many the
  // site gives no transition: holding one restyles it twice for nothing.
  private holdStill(elements: Element[], moving: MovingElement[]): Element[] {
    this.finishTransitions(moving);
    const own = new Set(elements);
    const held = moving.map(({ el }) => el).filter((el) => own.has(el) && !this.endingTransitions.has(el));
    for (const el of held) el.setAttribute(STILL_ATTR, '');
    return held;
  }

  // Listing the animations of an element brings its style up to date, with the
  // marks back while it is still held.
  private letGo(held: Element[], moving: MovingElement[]): void {
    if (held.length === 0) return;
    this.finishTransitions(moving);
    for (const el of held) el.removeAttribute(STILL_ATTR);
  }

  // What is read of an element depends on its own style, on the colour it
  // inherits and on the backgrounds beneath it: on transitions of the element
  // and of its ancestors, of which few have any.
  private movingAmong(elements: Element[]): MovingElement[] {
    const read = new Set(elements);
    for (const el of elements) {
      for (let node = flatParentOf(el); node && !read.has(node); node = flatParentOf(node)) read.add(node);
    }
    return [...read].flatMap((el) => {
      const style = this.view.getComputedStyle(el);
      const withPseudo = style.position !== 'static' && BACKDROPS.some((pseudo) => hasTransition(this.view.getComputedStyle(el, pseudo)));
      return withPseudo || hasTransition(style) ? [{ el, withPseudo }] : [];
    });
  }

  // Transitions are ended at once, so that e-ink shows no frame in between.
  // Finishing one outright makes Chrome lay the whole page out again, tens of
  // milliseconds on a large page, so only those about to be read are
  // finished; the rest are sped up to end by the next frame, which costs
  // nothing.
  // A CSS transition can be ended only once it exists; the transitionrun event
  // comes before the frame that would show its start.
  // The elements are asked one by one, as Firefox walks the whole document to
  // list its animations, a millisecond on a phone, several times in each of
  // the hundreds of slices a long page is scanned in.
  private finishTransitions(moving: MovingElement[]): void {
    const ending = moving.filter(({ el, withPseudo }) => {
      const transitions = el.getAnimations({ subtree: withPseudo }).filter((animation) => transitionTarget(animation) === el);
      for (const transition of transitions) transition.finish();
      return transitions.length > 0;
    });
    this.noteEnding(ending.map(({ el }) => el));
  }

  // A tree lists none of the animations of the shadow trees in it.
  private hurryTransitions(trees: Iterable<Tree>): void {
    const ending: Element[] = [];
    for (const animation of [...trees].flatMap((tree) => tree.getAnimations())) {
      const target = transitionTarget(animation);
      if (!target) continue;
      if (animation.playState === 'running' && animation.playbackRate < HURRIED_RATE) animation.updatePlaybackRate(HURRIED_RATE);
      ending.push(target);
    }
    this.noteEnding(ending);
  }

  private noteEnding(ending: Element[]): void {
    if (ending.length === 0) return;
    const round = ++this.finishRound;
    for (const target of ending) this.endingTransitions.set(target, round);
    this.view.requestAnimationFrame(() => {
      for (const [target, finished] of this.endingTransitions) {
        if (finished <= round) this.endingTransitions.delete(target);
      }
    });
  }

  // A shallow scan sees only the element itself, yet its colour is inherited,
  // its surface decides those of the elements inside it, and the text inside
  // it is checked for contrast only while it shows.
  private lookOf(el: Element): string {
    return [PAPER_ATTR, MEDIA_ATTR, TINT_ATTR].map((attr) => el.getAttribute(attr)).join('|') + this.looks.get(el);
  }

  private resetSurfaces(scanned: Element[]): void {
    this.surfaces.reset();
    this.surfaceStates.clear();
    this.fixedInLayers.clear();
    this.videosInTrees.clear();
    this.scanned = new Set(scanned);
  }

  private collect(root: Element): Element[] {
    if (!isScanned(root)) return [];
    if (this.isFar(root)) {
      this.putOff(root);
      return [];
    }
    const walker = this.componentWalker(root, true);
    const elements: Element[] = [root];
    for (let el = walker.next(); el; el = walker.next()) elements.push(el);
    return elements;
  }

  private componentWalker(root: Element, putsOffFar: boolean): ComponentWalker {
    return new ComponentWalker(
      root,
      (tree) => this.walk(tree, putsOffFar),
      (el) => this.enterComponent(el),
    );
  }

  private walk(root: Node, putsOffFar: boolean): TreeWalker {
    return this.doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
      acceptNode: (node) => {
        const el = node as Element;
        if (!isScannedKind(el)) return NodeFilter.FILTER_REJECT;
        if (putsOffFar && this.isFar(el)) {
          this.putOff(el);
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
  }

  // A large page holds hundreds of thousands of elements, and inspecting them
  // all at once stalls it for seconds; so what lies a viewport or more away
  // is scanned once it nears, or in idle time before that. Putting off a
  // single element saves less than measuring it. An element without area is
  // walked into: its content may lie anywhere, as with display: contents or
  // a container of floats. The bounds are taken a pixel wider than the
  // observer's, which measures without the scrollbar and counts a touching
  // edge as intersecting, so that nothing put off is near already. What was
  // scanned in idle time once waits until it nears again: a site may load its
  // styles sheet by sheet, and scanning a long feed anew for each keeps a phone
  // busy for seconds.
  private isFar(el: Element): boolean {
    if ((!el.firstElementChild && !el.shadowRoot) || el === this.doc.body || el === this.doc.documentElement) return false;
    const { top, bottom, left, right, width, height } = el.getBoundingClientRect();
    if (width === 0 || height === 0) return false;
    const { innerWidth, innerHeight } = this.view;
    return bottom < -innerHeight - 1 || top > 2 * innerHeight + 1 || right < -innerWidth - 1 || left > 2 * innerWidth + 1;
  }

  private putOff(el: Element): void {
    this.putOffInScan = true;
    if (!this.looks.has(el) && !this.styledBlocks.has(el)) this.unstyledBlocks.push(el);
    this.nearObserver.observe(el);
    if (this.backfilled.has(el)) return;
    this.far.add(el);
    this.backfillCallback ||= this.view.requestIdleCallback(this.backfill);
  }

  private bringNear(el: Element): void {
    this.far.delete(el);
    this.nearObserver.unobserve(el);
    if (el === this.farRoot) {
      this.farRoot = null;
      this.farWalker = null;
    }
  }

  private scanNearing(entries: IntersectionObserverEntry[]): void {
    if (!this.isRunning()) return;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      this.bringNear(target);
      this.schedule(target, true);
    }
  }

  // Every frame after a slice paints the page anew, which on a large page
  // takes as long as a short slice; and while frames follow one another the
  // idle deadline leaves only a few milliseconds. So a slice runs past it,
  // staying well short of a long task, and gives way as soon as the user
  // presses or types.
  private readonly backfill = (): void => {
    this.backfillCallback = 0;
    if (!this.isRunning()) return;
    const remains = this.backfillSlicer.run((size) => {
      const elements = this.nextFarElements(size);
      if (elements.length === 0) return false;
      this.styleReachedTrees();
      this.scanElements(elements);
      return true;
    }, isInputPending);
    if (remains) this.backfillCallback = this.view.requestIdleCallback(this.backfill);
  };

  private nextFarElements(count: number): Element[] {
    const elements: Element[] = [];
    while (elements.length < count) {
      if (this.farWalker) {
        const el = this.farWalker.next();
        if (el) elements.push(el);
        else {
          this.backfilled.add(this.farRoot!);
          this.bringNear(this.farRoot!);
        }
        continue;
      }
      const [root] = this.far;
      if (!root) break;
      if (!root.isConnected) {
        this.bringNear(root);
        continue;
      }
      this.farRoot = root;
      this.farWalker = this.componentWalker(root, false);
      elements.push(root);
    }
    return elements;
  }

  private inspect(el: Element): Inspection {
    const style = this.view.getComputedStyle(el);
    this.looks.set(el, `|${style.color}|${style.backgroundColor}|${style.opacity === '0'}|${htmlName(el) === 'video' && isShown(el)}`);
    const marks: [string, string][] = [];
    const shadow = shadowTreatment(style.boxShadow);
    if (shadow) marks.push([SHADOW_ATTR, shadow]);
    if (isGradientOnly(style.backgroundImage)) {
      if (isTextClipped(style)) marks.push([GRADIENT_ATTR, 'text']);
      else if (!this.isOverVideo(el) && !this.isGroundOfLayer(el, style)) marks.push([GRADIENT_ATTR, 'background']);
    }
    if (hasDropShadow(style.filter)) marks.push([DROP_SHADOW_ATTR, '']);
    const surface = this.surfaceOf(el);
    if (surface.media) marks.push([MEDIA_ATTR, '']);
    if (surface.inverted && this.isBackgroundPhoto(el, style)) marks.push([PHOTO_ATTR, '']);
    if (surface.paper) {
      marks.push([PAPER_ATTR, surface.fromDark ? FROM_DARK : '']);
      this.originalBackgrounds.set(el, this.surfaces.siteBackground(el));
      const backdrop = this.surfaces.backdrop(el);
      if (backdrop) marks.push([BACKDROP_ATTR, backdrop.slice(2)]);
    }
    if (surface.tint) marks.push([TINT_ATTR, surface.warm ? WARM : '']);
    const borders = shownBorderSides(style);
    const frame = frameOf(el, borders, surface, shadow);
    let tile: Tile | null = null;
    if (frame === DOTTED_FRAME && this.isJoinedControl(el)) marks.push([FRAME_ATTR, SOLID_FRAME]);
    else if (frame && !(frame === DOTTED_FRAME && this.isOverVideo(el))) {
      marks.push([FRAME_ATTR, frame]);
      if (surface.tint && !el.matches(CLICKABLE_SELECTOR)) tile = { color: this.tileColor(el), frame, borders };
    } else if (surface.tint && !surface.standsOut && style.position === 'absolute' && this.sticksOut(el)) {
      tile = { color: this.tileColor(el), frame: '', borders };
    }
    const icon = surface.fromDark && !this.isBareOverVideo(el) ? this.iconTreatment(el, style, surface) : null;
    if (icon !== null) marks.push([ICON_ATTR, icon]);
    if (this.needsUnderline(el, style)) marks.push([LINK_ATTR, '']);
    if (isMasked(style)) marks.push([MASK_ATTR, '']);
    if (borders.length > 0) marks.push([BORDER_ATTR, borders.join(' ')]);
    const layer = this.layerOf(el);
    if (layer) marks.push([LAYER_ATTR, layer]);
    // The marks below replace the filter the site set; what it set besides a
    // drop shadow is kept and the mark's own function added to it.
    const refiltered = marks.some(
      ([attr, value]) => attr === DROP_SHADOW_ATTR || attr === MEDIA_ATTR || (attr === ICON_ATTR && value === ''),
    );
    return { el, marks, siteFilter: refiltered ? withoutDropShadows(style.filter) : '', hasText: this.hasText(el), tile };
  }

  // Reddit lays the sheet asking to get its app right on a layer over the whole
  // page, which fades from white to nothing and is all the sheet has beneath
  // it: without the gradient its text runs into that of the page.
  private isGroundOfLayer(el: Element, style: CSSStyleDeclaration): boolean {
    if (!this.surfaces.isSpreadOverViewport(el, style)) return false;
    const { inverted } = this.surfaceOf(el);
    return gradientColors(style.backgroundImage).some((value) => {
      const color = this.surfaces.color(value);
      return !!color && color.a === 1 && displayedGray(color, inverted) >= FAINT_LEVEL;
    });
  }

  private sticksOut(el: Element): boolean {
    const parent = flatParentOf(el);
    return !!parent && !liesWithin(shownBoxOf(el), parent.getBoundingClientRect());
  }

  private tileColor(el: Element): string {
    const { r, g, b } = this.surfaces.background(el)!;
    return [r, g, b].map(Math.round).join();
  }

  // Tiles of one colour standing edge to edge are framed as one block. A tile
  // scanned alone changes the frames of those around it, so all the tiles of
  // its colour are measured again.
  private joinTiles(inspections: Inspection[]): [Element, string][] {
    const colors = new Set<string>();
    for (const { el, tile } of inspections) {
      const color = this.tiles.get(el)?.color;
      if (color && color !== tile?.color) colors.add(color);
      if (tile) {
        colors.add(tile.color);
        this.tiles.set(el, tile);
      } else this.tiles.delete(el);
    }
    return this.monochrome ? [...colors].flatMap((color) => this.framesOfTiles(color)) : [];
  }

  private framesOfTiles(color: string): [Element, string][] {
    const tiles: [Element, Tile][] = [];
    for (const [el, tile] of this.tiles) {
      if (!el.isConnected) this.tiles.delete(el);
      else if (tile.color === color) tiles.push([el, tile]);
    }
    if (tiles.length > MAX_JOINED_TILES) return tiles.map(([el, { frame }]) => [el, frame]);
    const boxes = tiles.map(([el]) => el.getBoundingClientRect());
    return tiles.map(([el, tile], i) => [el, frameOfTile(tile, outerSides(boxes[i]!, boxes))]);
  }

  // Buttons painted as the block that holds them, such as the two arrows of a
  // vote counter, make one control with it.
  private isJoinedControl(el: Element): boolean {
    const background = this.surfaces.background(el);
    if (!background) return false;
    return [...el.querySelectorAll(CLICKABLE_SELECTOR)].some((button) => {
      const own = this.hasOwnBackground(button) ? this.surfaces.background(button) : null;
      return !!own && channelDistance(own, background) < 1;
    });
  }

  // A dotted frame sets a white block apart from a white page; a caption laid
  // straight over a video stands out against the picture, and the frame only
  // adds noise. A block on a panel over the video still has white around it.
  private isOverVideo(el: Element): boolean {
    const videos = this.videosAround(el);
    if (videos.length === 0) return false;
    const box = shownBoxOf(el);
    return videos.some(
      (video) =>
        !containsAcross(el, video) &&
        isShown(video) &&
        liesWithin(box, video.getBoundingClientRect()) &&
        isWithinPlayer(el, video) &&
        this.isBareUpTo(video, el),
    );
  }

  private isBareOverVideo(el: Element): boolean {
    return !this.hasOwnBackground(el) && this.isOverVideo(el);
  }

  private videosAround(el: Element): Element[] {
    const videos: Element[] = [];
    for (let node: Element | null = el; node; ) {
      const tree = node.getRootNode() as Tree;
      videos.push(...this.videosIn(tree));
      node = isShadowRoot(tree) ? tree.host : null;
    }
    return videos;
  }

  private videosIn(tree: Tree): Element[] {
    let videos = this.videosInTrees.get(tree);
    if (!videos) {
      videos = [...tree.querySelectorAll('video')];
      this.videosInTrees.set(tree, videos);
    }
    return videos;
  }

  private isBareUpTo(video: Element, el: Element): boolean {
    for (let node = parentOf(el); node && !containsAcross(node, video); node = parentOf(node)) {
      if (this.hasOwnBackground(node)) return false;
      if ([...node.children].some((child) => !containsAcross(child, el) && this.hasOwnBackground(child) && this.isBackdrop(child))) return false;
    }
    return true;
  }

  // The filter the top layer takes makes a dialog or popover the containing
  // block of its position: fixed descendants, which then move off the places
  // the site gave them in the viewport. Such a layer is filtered in parts
  // instead: each branch holding no fixed descendant takes the filter.
  private layerOf(el: Element): string | null {
    const host = el.closest(TOP_LAYER_HOSTS);
    if (!host) return null;
    const fixed = this.fixedIn(host);
    const holdsFixed = (node: Element): boolean => fixed.some((f) => f !== node && node.contains(f));
    if (holdsFixed(el)) return SPLIT_LAYER;
    const parent = el.parentElement;
    return el !== host && parent && holdsFixed(parent) ? LAYER_PART : null;
  }

  private fixedIn(host: Element): Element[] {
    let fixed = this.fixedInLayers.get(host);
    if (!fixed) {
      fixed = [...host.querySelectorAll('*')].filter(
        (el) => !isOwnUi(el) && this.view.getComputedStyle(el).position === 'fixed',
      );
      this.fixedInLayers.set(host, fixed);
    }
    return fixed;
  }

  // Grayscale and the contrast fix take away the colour that set a link apart
  // from the words around it, so such a link needs its underline back: one
  // inside running text, or one the site coloured apart from its text. Links
  // of menus and page bars are left as they are.
  private needsUnderline(el: Element, style: CSSStyleDeclaration): boolean {
    if (htmlName(el) !== 'a' || !el.hasAttribute('href') || style.display !== 'inline') return false;
    if (style.textDecorationLine.includes('underline') || style.borderBottomStyle !== 'none') return false;
    const parent = flatParentOf(el);
    if (!parent || !containsText(el) || closestAcross(el, NAVIGATION_SELECTOR)) return false;
    return hasTextBeside(el) || this.isColouredApart(el, parent);
  }

  private isColouredApart(el: Element, parent: Element): boolean {
    const own = this.surfaces.color(this.siteColor(el));
    const around = this.surfaces.color(this.siteColor(parent));
    return !!own && !!around && channelDistance(own, around) >= LINK_COLOUR_DISTANCE;
  }

  // The colour the site gave an element, before any contrast fix. An element
  // showing the same colour as a fixed ancestor is taken to inherit it, so its
  // site colour is that ancestor's.
  private siteColor(el: Element): string {
    const color = this.view.getComputedStyle(el).color;
    for (let node: Element | null = el; node; node = flatParentOf(node)) {
      if (node !== el && this.view.getComputedStyle(node).color !== color) break;
      if (node.hasAttribute(FIX_ATTR)) return this.originalColors.get(node) ?? color;
    }
    return color;
  }

  private surfaceOf(el: Element): Surface {
    let surface = this.surfaceStates.get(el);
    if (!surface) {
      surface = this.scanned.has(el) ? this.measureSurface(el) : this.markedSurface(el);
      this.surfaceStates.set(el, surface);
    }
    return surface;
  }

  private surfaceAbove(el: Element): Surface {
    const parent = flatParentOf(el);
    if (parent) return this.surfaceOf(parent);
    return { inverted: this.tone === 'dark', ...FLAT_SURFACE };
  }

  private markedSurface(el: Element): Surface {
    const above = this.surfaceAbove(el);
    const inverted = this.shownInverted(el, el.getAttribute(LAYER_ATTR), above);
    const media = el.hasAttribute(MEDIA_ATTR);
    const paper = el.hasAttribute(PAPER_ATTR);
    const tint = el.hasAttribute(TINT_ATTR);
    const warm = el.getAttribute(TINT_ATTR) === WARM;
    const transparent = !paper && (isPaintedForIcon(el) || !this.hasOwnBackground(el));
    const fromDark = paper ? el.getAttribute(PAPER_ATTR) === FROM_DARK : above.fromDark && transparent;
    const onTint = tint || (transparent && !media && above.onTint);
    const standsOut = el.hasAttribute(FRAME_ATTR);
    return { inverted: inverted !== media, media, paper, fromDark, tint, warm, onTint, standsOut, seamless: false };
  }

  // An off-white surface without colour, such as a panel body, turns plain
  // white: tinting it would swallow the coloured rows it holds.
  // A surface repainted inside a tint gets paper instead, so nested blocks
  // such as a button on a card stay apart without frames; one of about the
  // same shade, like a cell of a coloured table row, continues the tint.
  // Surfaces are repainted, never inverted with a filter: a filter turns the
  // element into a stacking context and a containing block, which traps the
  // z-index of dropdowns inside it and moves its position: fixed descendants.
  // Content drawn for the dark surface is handled on its own: text through the
  // contrast fix, icons with a filter of their own.
  private measureSurface(el: Element): Surface {
    const above = this.surfaceAbove(el);
    const inverted = this.shownInverted(el, this.layerOf(el), above);
    const style = this.view.getComputedStyle(el);
    if (this.isMedia(el, style)) {
      return { ...FLAT_SURFACE, inverted: false, media: inverted };
    }
    const own = this.surfaces.ownBackground(el);
    const background =
      own && own.a > 0 && !this.surfaces.isOverlay(el) ? this.surfaces.background(el) : null;
    if (!background) {
      return { ...above, inverted, media: false, paper: false, tint: false, warm: false, standsOut: false, seamless: false };
    }
    const shownDark = isDark(background) !== inverted;
    const shownGray = displayedGray(background, inverted);
    const paper = shownGray < PAPER_LEVEL && (!shownDark || this.canRepaint(el));
    const faint = !shownDark && shownGray >= FAINT_LEVEL && chroma(background) < MIN_TINT_CHROMA;
    const parent = flatParentOf(el);
    const beneath = parent && this.surfaces.background(parent);
    const continues =
      !!beneath && Math.abs(shownGray - displayedGray(beneath, inverted)) < SAME_SURFACE_LEVELS;
    const tint =
      paper &&
      !faint &&
      (!above.onTint || continues) &&
      !this.paintsWholePage(el);
    const warm = tint && chroma(background) >= MIN_TINT_CHROMA && isWarm(background);
    // In monochrome the tints turn white, so a surface their shade set apart
    // from its surroundings is set apart by a frame.
    const standsOut = tint !== above.onTint;
    const seamless = !!beneath && channelDistance(background, beneath) < 1;
    return { inverted, media: false, paper, fromDark: paper && shownDark, tint, warm, onTint: tint, standsOut, seamless };
  }

  // A layer split for its fixed descendants is never inverted, on a dark page
  // either: the host shows without a filter, so its parts, inverted alone,
  // would turn their text against a background that stays as it is.
  private shownInverted(el: Element, layer: string | null, above: Surface): boolean {
    if (layer && el.closest(TOP_LAYER_HOSTS)?.matches(SHOWN_TOP_LAYER)) return false;
    return above.inverted;
  }

  // Small empty dark boxes are left alone: they are dividers, dots and state
  // indicators whose darkness is the information. An empty box laid over the
  // whole of its parent, beneath content of the parent, is the parent's
  // backdrop instead, as design systems paint the background of a button; the
  // fill of a full progress bar covers its track too, but holds nothing above.
  // The track of a slider over a video holds its fill and its knob, all of them
  // drawn to be seen against the picture.
  private canRepaint(el: Element): boolean {
    if (!containsText(el) && !el.querySelector(DRAWN) && componentRootOf(el) === null && this.isOverVideo(el)) return false;
    return el.firstElementChild !== null || componentRootOf(el) !== null || this.hasText(el) || isMediaSized(el) || this.isBackdrop(el);
  }

  private isBackdrop(el: Element): boolean {
    const parent = parentOf(el);
    if (!parent || parent === this.doc.body || parent === this.doc.documentElement) return false;
    const hasContentBeside = [...el.parentNode!.children].some((child) => child !== el) || [...el.parentNode!.childNodes].some(isWrittenText);
    if (!hasContentBeside) return false;
    const own = el.getBoundingClientRect();
    const outer = parent.getBoundingClientRect();
    return (
      own.width > 0 &&
      Math.abs(own.left - outer.left) < 1 &&
      Math.abs(own.top - outer.top) < 1 &&
      Math.abs(own.right - outer.right) < 1 &&
      Math.abs(own.bottom - outer.bottom) < 1
    );
  }

  private hasOwnBackground(el: Element): boolean {
    const own = this.surfaces.ownBackground(el);
    return !!own && own.a > 0;
  }

  private hasText(el: Element): boolean {
    if (el.tagName.toLowerCase() === 'svg') return this.isColoredSvg(el);
    if (isMasked(this.view.getComputedStyle(el))) return true;
    return hasOwnText(el) || (el.firstChild === null && this.hasGeneratedContent(el));
  }

  private hasGeneratedContent(el: Element): boolean {
    return ['::before', '::after'].some(
      (pseudo) => !EMPTY_CONTENT.has(this.view.getComputedStyle(el, pseudo).content),
    );
  }

  private isColoredSvg(svg: Element): boolean {
    const shape = svg.querySelector(SVG_SHAPES);
    if (!shape) return false;
    const { fill, stroke, color } = this.view.getComputedStyle(shape);
    return (fill === 'none' ? stroke : fill) === color;
  }

  // A translucent button laid over a video counts as gray rather than dark, as
  // the video beneath it is no ancestor, and a mid-gray one is not dark either;
  // a white icon either holds would vanish once the button turns white. It is
  // judged after the text is fixed, as its shapes may take the text's colour.
  private markLostIcons(svgs: Element[]): void {
    const judged = svgs.flatMap((svg) => {
      const plate = this.plateBeneath(svg);
      return plate ? [{ svg, lost: this.isLostOn(plate, svg) }] : [];
    });
    for (const { svg, lost } of judged) {
      if (lost) svg.setAttribute(ICON_ATTR, '');
      else svg.removeAttribute(ICON_ATTR);
    }
  }

  // The surface a light icon sits on, if it was light too and is now paper; on
  // one that was dark the icon is treated along with the surface.
  private plateBeneath(svg: Element): Element | null {
    if (this.hasOwnBackground(svg)) return null;
    for (let node = flatParentOf(svg); node; node = flatParentOf(node)) {
      if (node.hasAttribute(PAPER_ATTR)) return node.getAttribute(PAPER_ATTR) === FROM_DARK ? null : node;
      if (this.hasOwnBackground(node)) return null;
    }
    return null;
  }

  private isLostOn(plate: Element, svg: Element): boolean {
    const { inverted } = this.surfaceOf(svg);
    const background = this.surfaces.background(plate);
    if (!background || displayedGray(background, inverted) >= FAINT_LEVEL) return false;
    if (this.isRefiltered(svg) || !this.isAllWhite(svg, inverted)) return false;
    return this.isIconSized(svg) && !this.paintsWholePage(plate) && !this.liesOnPicture(svg, plate);
  }

  // Measuring lays the page out anew after the marks, so it comes last.
  private isIconSized(svg: Element): boolean {
    const { width, height } = svg.getBoundingClientRect();
    return Math.max(width, height) <= MAX_ICON_SIZE;
  }

  private isRefiltered(svg: Element): boolean {
    return !svg.hasAttribute(ICON_ATTR) && withoutDropShadows(this.view.getComputedStyle(svg).filter) !== '';
  }

  // What a sprite, a gradient or a picture shows cannot be read from the
  // style, so an icon holding one is left as it is.
  private isAllWhite(svg: Element, inverted: boolean): boolean {
    if (svg.querySelector(SVG_UNREADABLE)) return false;
    let painted = false;
    for (const shape of svg.querySelectorAll(SVG_SHAPES)) {
      if (shape.closest(SVG_DEFINITIONS)) continue;
      const { display, fill, stroke } = this.view.getComputedStyle(shape);
      if (display === 'none') continue;
      for (const paint of [fill, stroke]) {
        if (paint === 'none') continue;
        const color = paint.startsWith('url(') ? null : this.surfaces.color(paint);
        if (color?.a === 0) continue;
        if (!color || displayedGray(color, inverted) < FAINT_LEVEL) return false;
        painted = true;
      }
    }
    return painted;
  }

  private liesOnPicture(svg: Element, plate: Element): boolean {
    const box = svg.getBoundingClientRect();
    return [...plate.querySelectorAll(PICTURES)].some((picture) => overlap(box, picture.getBoundingClientRect()));
  }

  // A background icon on an element with content, such as the arrow of a
  // select, is blended against the element's own paper instead of filtered:
  // a filter would invert that paper and the content too, and trap the
  // select's dropdown under the blocks that follow it. The blend mixes the
  // image with the element's background colour only, so a transparent element
  // is painted the colour that showed through it.
  private iconTreatment(el: Element, style: CSSStyleDeclaration, surface: Surface): string | null {
    if (el.tagName.toLowerCase() === 'svg') return this.isColoredSvg(el) ? null : '';
    if (htmlName(el) === 'img') return this.isPhoto(el as HTMLImageElement) ? null : '';
    if (!hasUrlImage(style.backgroundImage) || isMediaSized(el)) return null;
    if (surface.paper) return BACKGROUND_ICON;
    return el.firstElementChild !== null || this.hasText(el) ? `on-${this.paintBeneath(el)}` : '';
  }

  private paintBeneath(el: Element): 'paper' | 'tint' | 'warm' {
    for (let node = flatParentOf(el); node; node = flatParentOf(node)) {
      const surface = this.surfaceOf(node);
      if (surface.tint) return surface.warm ? 'warm' : 'tint';
      if (surface.paper || this.hasOwnBackground(node)) return 'paper';
    }
    return 'paper';
  }

  private isMedia(el: Element, style: CSSStyleDeclaration): boolean {
    if (MEDIA_TAGS.has(htmlName(el))) return true;
    if (htmlName(el) === 'img') return this.isPhoto(el as HTMLImageElement);
    return (
      el.firstElementChild === null &&
      !isGradientOnly(style.backgroundImage) &&
      hasUrlImage(style.backgroundImage) &&
      isMediaSized(el)
    );
  }

  // A photo behind content, such as a hero banner, cannot take the media
  // filter, which would turn the content back too; it is blended with white
  // instead. The blend fills transparent parts white as well, so only JPEG,
  // which keeps no transparency, is blended: WebP and AVIF may carry it, and
  // image services often name no format at all.
  private isBackgroundPhoto(el: Element, style: CSSStyleDeclaration): boolean {
    if (el.firstElementChild === null || !hasUrlImage(style.backgroundImage) || !isMediaSized(el)) return false;
    const urls = backgroundUrls(style.backgroundImage);
    return urls.length > 0 && urls.every(isJpegSource);
  }

  private paintsWholePage(el: Element): boolean {
    if (el === this.doc.documentElement || el === this.doc.body) return true;
    const { width, height } = el.getBoundingClientRect();
    const viewport = viewportSize(this.doc);
    return width >= viewport.width && height >= viewport.height;
  }

  private isPhoto(img: HTMLImageElement): boolean {
    const src = img.currentSrc || img.src;
    if (isJpegSource(src)) return true;
    return !isSvgSource(src) && img.complete && isMediaSized(img);
  }

  private fixText(targets: Element[]): void {
    if (targets.length === 0) return;
    const moving = this.movingAmong(targets);
    const held = this.holdStill(targets, moving);
    this.fixTextAmong(targets, moving);
    this.letGo(held, moving);
  }

  private fixTextAmong(targets: Element[], moving: MovingElement[]): void {
    for (const target of targets) {
      target.removeAttribute(FIX_ATTR);
      target.removeAttribute(OPAQUE_ATTR);
    }
    this.finishTransitions(moving);
    this.resetSurfaces([]);
    const fixes = targets.flatMap((target) => {
      const tone = this.contrastFix(target);
      if (!tone) return [];
      const translucent = isTranslucent(this.view.getComputedStyle(target));
      return [{ target, tone, translucent, color: this.siteColor(target) }];
    });
    for (const { target, tone, translucent, color } of fixes) {
      this.originalColors.set(target, color);
      target.setAttribute(FIX_ATTR, tone);
      if (translucent) target.setAttribute(OPAQUE_ATTR, '');
    }
  }

  // Text laid straight over a video keeps the site's colour, chosen for the
  // picture: the background known here is the one the video covers.
  private contrastFix(el: Element): Tone | null {
    const tone = this.readableTone(el);
    return tone && !this.surfaceOf(el).inverted && this.isBareOverVideo(el) ? null : tone;
  }

  // Text on a tint is always made black: it passes the contrast threshold in
  // the site's own colours, yet coloured text on a gray band reads poorly on
  // e-ink.
  private readableTone(el: Element): Tone | null {
    const style = this.view.getComputedStyle(el);
    const ink = isMasked(style) ? style.backgroundColor : style.webkitTextFillColor || style.color;
    const fill = this.surfaces.color(ink);
    if (!fill || fill.a === 0) return null;
    if (this.surfaces.opacity(el) < MIN_SHOWN_OPACITY) return null;
    const { inverted, onTint } = this.surfaceOf(el);
    if (onTint) return 'ink';
    const background = this.surfaces.shownBackground(el);
    if (!background) return null;
    const text = composite({ ...fill, a: fill.a * Number(style.opacity) }, background);
    return (this.monochrome ? pureToneFix : toneFix)(text, background, inverted);
  }

  private detectTone(): PageTone {
    this.resetSurfaces([]);
    const canvas = this.unmarkedCanvasBackground();
    if (canvas) return isDark(canvas) ? 'dark' : 'light';
    const { innerWidth, innerHeight } = this.view;
    let dark = 0;
    let light = 0;
    for (const [x, y] of TONE_SAMPLES) {
      const el = this.doc
        .elementsFromPoint(innerWidth * x, innerHeight * y)
        .find((candidate) => !this.surfaces.isInsideOverlay(candidate));
      const background = el && this.surfaces.background(el);
      if (!background) continue;
      if (isDark(background)) dark++;
      else light++;
    }
    return dark > light ? 'dark' : 'light';
  }

  // The canvas is read with its own paint, not the paper it was given, or a
  // page switching themes would only ever see the tone it was adapted to.
  // Only the canvas is held still while its paper is off: holding the whole
  // tree would restyle every element of the page twice. A descendant that
  // inherits the background and transitions it is sped up to its end by the
  // next frame, as any transition of an element not read here is.
  private unmarkedCanvasBackground(): Rgba | null {
    const root = this.doc.documentElement;
    const canvas = [root, this.doc.body].filter((el): el is HTMLElement => !!el?.hasAttribute(PAPER_ATTR));
    if (canvas.length === 0) return this.canvasBackground();
    const marks = canvas.map((el) => [el, el.getAttribute(PAPER_ATTR)!] as const);
    const moving = this.movingAmong(canvas);
    const held = this.holdStill(canvas, moving);
    for (const [el] of marks) el.removeAttribute(PAPER_ATTR);
    this.finishTransitions(moving);
    try {
      return this.canvasBackground();
    } finally {
      for (const [el, value] of marks) el.setAttribute(PAPER_ATTR, value);
      this.letGo(held, moving);
    }
  }

  private canvasBackground(): Rgba | null {
    const { body, documentElement } = this.doc;
    const painted = [documentElement, body].some((el) => {
      const own = el && this.surfaces.color(this.view.getComputedStyle(el).backgroundColor);
      return !!own && own.a > 0;
    });
    return painted ? this.surfaces.background(body ?? documentElement) : null;
  }

  private pauseIfAutoplaying(video: HTMLVideoElement): void {
    if (this.seenVideos.has(video)) return;
    this.seenVideos.add(video);
    if (video.autoplay && !video.paused && !this.userPlayedVideo && !this.isUserStarted(video)) video.pause();
  }

  private isUserStarted(video: Element): boolean {
    const input = this.userInput;
    if (!input || performance.now() - input.time > USER_PLAY_WINDOW_MS) return false;
    return input.anywhere || (input.target !== null && isWithinPlayer(input.target, video));
  }

  // Only input the user gave counts: a touch that turns into a scroll ends in
  // pointercancel, and keys count only inside the video's player, so paging
  // through the article, with vim keys too, does not start its videos.
  private readonly recordUserInput = (event: Event): void => {
    if (!event.isTrusted && !isPressedForUser()) return;
    if (isFromOwnUi(event)) return;
    if (event.type === 'pointercancel') {
      if (this.userInput?.type === 'pointerdown') this.userInput = null;
      return;
    }
    const target = event.composedPath()[0];
    this.userInput = {
      type: event.type,
      time: performance.now(),
      target: target instanceof Element ? target : null,
      anywhere: event.type !== 'keydown' || MEDIA_KEYS.has((event as KeyboardEvent).code),
    };
  };

  // Not navigator.userActivation: in Chromium 1208 and 1255 (Playwright 1.65
  // builds) it was intermittently active on freshly opened documents, which
  // let autoplay through; no upstream issue was found.
  private readonly pauseAutoplay = (event: Event): void => {
    const video = event.target as HTMLVideoElement;
    if (htmlName(video) !== 'video' || !this.isRunning()) return;
    this.seenVideos.add(video as HTMLVideoElement);
    if (this.isUserStarted(video)) this.userPlayedVideo = true;
    else if (!this.userPlayedVideo) video.pause();
  };

  // Transitions are ended together, once a frame: every lookup of one runs
  // over all the animations of the document. A frame callback requested while
  // transition events are dispatched still runs before that frame is painted.
  private readonly onTransitionRun = (event: Event): void => {
    this.movingTrees.add((event.target as Node).getRootNode() as Tree);
    this.transitionFrame ||= this.view.requestAnimationFrame(() => {
      this.transitionFrame = 0;
      const trees = new Set(this.movingTrees);
      this.movingTrees.clear();
      this.hurryTransitions(trees);
    });
  };

  // An element fading in reads transparent while its fade runs, so it is
  // scanned again once the fade is over, and so is an icon changing its paint.
  private readonly onTransitionEnd = (event: Event): void => {
    const { target, propertyName } = event as TransitionEvent;
    if (!(target instanceof Element)) return;
    if (propertyName === 'opacity') this.schedule(target, false);
    if (SVG_PAINT_PROPERTIES.has(propertyName)) this.onShapeChanged(target);
  };

  private readonly onResourceLoad = (event: Event): void => {
    const el = event.target as Element;
    if (htmlName(el) === 'img') this.schedule(el, false);
    else if (isStylesheetLink(el)) this.onStylesChanged(el);
  };

  private readonly onPointerOver = (event: Event): void => {
    if (isFromOwnUi(event)) return this.hover(null);
    const clickable = event.composedPath().find((node) => node instanceof Element && node.matches(CLICKABLE_SELECTOR));
    this.hover((clickable as Element | undefined) ?? null);
  };

  // Like hover colours, the site's :focus and :focus-within rules change no
  // attribute that a mutation would report. The blocks around the focus are
  // rescanned shallow, which deepens where their look changed; so is a focused
  // block that is no control, such as a page container focused by a click on
  // its text, whose deep scan would cover the page on every click.
  private readonly onFocusChange = (event: Event): void => {
    const [target] = event.composedPath();
    if (!this.isRunning() || !(target instanceof Element) || isFromOwnUi(event)) return;
    this.reachFocusedShadows(event.target as Element);
    const clickable = closestAcross(target, CLICKABLE_SELECTOR);
    const focused = clickable ?? target;
    this.schedule(focused, clickable !== null);
    for (let node = flatParentOf(focused); node && node !== this.doc.body; node = flatParentOf(node)) this.schedule(node, false);
  };

  // A modal dialog takes the focus as it opens, so one inside a shadow tree
  // that no scan has reached yet, or whose sheets the site has set anew since,
  // is reached through the focus. Listened to from the document, the focus
  // seems to stay on the outermost host.
  private reachFocusedShadows(focused: Element): void {
    for (let el = focused; ; ) {
      const root = shadowRootOf(el);
      const inner = root?.activeElement;
      if (!root || !inner || inner === el) return;
      this.reachComponent(el, root);
      el = inner;
    }
  }

  // A tree reached for the first time outside a walk is yet to be scanned.
  private reachComponent(el: Element, root: ShadowRoot): void {
    if (this.watch(root)) this.schedule(el, true);
    this.adoptSheet(root);
  }

  private enterComponent(el: Element): ShadowRoot | null {
    const root = componentRootOf(el);
    if (root) {
      this.watch(root);
      this.unstyledTrees.push(root);
    } else if (isCustom(el) && !el.matches(':defined')) this.awaitUpgrade(el);
    return root;
  }

  // Neither an element becoming the component its name stands for nor the
  // shadow tree it then gets is reported by any event or mutation, and Chrome
  // gives content scripts no customElements to wait on. The waits double, as
  // frameworks such as Angular use names that are never defined.
  private awaitUpgrade(el: Element): void {
    if (this.awaitingUpgrade.has(el)) return;
    this.awaitingUpgrade.add(el);
    if (this.upgradeCheckWait > FIRST_UPGRADE_CHECK_MS) {
      this.view.clearTimeout(this.upgradeTimer);
      this.upgradeTimer = 0;
      this.upgradeCheckWait = FIRST_UPGRADE_CHECK_MS;
    }
    this.upgradeTimer ||= this.view.setTimeout(this.checkUpgrades, this.upgradeCheckWait);
  }

  private readonly checkUpgrades = (): void => {
    this.upgradeTimer = 0;
    if (!this.isRunning()) return;
    for (const el of this.awaitingUpgrade) {
      if (el.isConnected && !el.matches(':defined')) continue;
      this.awaitingUpgrade.delete(el);
      if (el.isConnected) this.schedule(el, true);
    }
    this.upgradeCheckWait *= 2;
    if (this.awaitingUpgrade.size === 0 || this.upgradeCheckWait > LAST_UPGRADE_CHECK_MS) return;
    this.upgradeTimer = this.view.setTimeout(this.checkUpgrades, this.upgradeCheckWait);
  };

  // Observers stop at a shadow tree. So do the events that are not composed,
  // and those of the pointer and the focus moving about within one tree. Tells
  // whether the tree was not watched yet.
  private watch(root: ShadowRoot): boolean {
    if (this.watchedTrees.has(root)) return false;
    this.watchedTrees.add(root);
    this.mutationObserver.observe(root, OBSERVED);
    const options = { capture: true, signal: this.watching.signal };
    root.addEventListener('transitionrun', this.onTransitionRun, options);
    root.addEventListener('transitionend', this.onTransitionEnd, options);
    root.addEventListener('transitioncancel', this.onTransitionEnd, options);
    root.addEventListener('play', this.pauseAutoplay, options);
    root.addEventListener('load', this.onResourceLoad, options);
    root.addEventListener('mouseover', this.onPointerOver, options);
    root.addEventListener('focusin', this.onFocusChange, options);
    root.addEventListener('focusout', this.onFocusChange, options);
    return true;
  }

  // Chrome gathers the rules of every shadow tree of the page anew once one of
  // them has got a sheet and a style is read. So the trees get theirs together:
  // after the walk, which measures as it goes, and with those of the blocks it
  // put off, rather than in each of the slices these are scanned in.
  private styleReachedTrees(): void {
    for (const root of this.unstyledTrees) this.adoptSheet(root);
    for (const block of this.unstyledBlocks) {
      this.styledBlocks.add(block);
      this.adoptSheetsIn(block);
    }
    this.unstyledTrees = [];
    this.unstyledBlocks = [];
  }

  private adoptSheetsIn(block: Element | ShadowRoot): void {
    for (const el of block instanceof Element ? [block, ...block.querySelectorAll('*')] : block.querySelectorAll('*')) {
      const root = isOwnUi(el) ? null : componentRootOf(el);
      if (!root) continue;
      this.adoptSheet(root);
      this.adoptSheetsIn(root);
    }
  }

  // A site may set the sheets of its shadow roots anew at any time, as
  // components re-render, dropping the one added here.
  private adoptSheet(root: ShadowRoot): void {
    if (root.adoptedStyleSheets.includes(this.shadowSheet)) return;
    try {
      root.adoptedStyleSheets.push(this.shadowSheet);
    } catch (error) {
      console.debug(error);
    }
  }

  private readonly onPointerOut = (event: Event): void => {
    if (!(event as MouseEvent).relatedTarget) this.hover(null);
  };

  // Hover colours come from the site's :hover rules, which no mutation
  // reports, so the element under the pointer is rescanned before the next
  // paint.
  private hover(clickable: Element | null): void {
    if (!this.isRunning()) return;
    const left = this.hovered;
    if (clickable === left) return;
    this.hovered = clickable;
    if (left?.isConnected) {
      left.removeAttribute(HOVER_ATTR);
      this.schedule(left, true);
    }
    if (clickable) {
      clickable.setAttribute(HOVER_ATTR, '');
      this.schedule(clickable, true);
    }
  }

  private onMutations(records: MutationRecord[]): void {
    const root = this.doc.documentElement;
    for (const record of records) {
      if (record.type === 'attributes') {
        const target = record.target as Element;
        const attr = record.attributeName!;
        if ((target === root || target === this.doc.body) && attr === 'style') {
          this.onCanvasStyleChanged(target);
        } else if (target === root || target === this.doc.body) {
          this.requestFullScan();
        } else if (isStyleSource(target) || htmlName(target) === 'link') {
          this.onStylesChanged(target);
        } else if (LOOK_ATTRS.includes(attr) || !STYLE_SOURCE_ATTRS.includes(attr)) {
          this.schedule(target, LOOK_ATTRS.includes(attr) && htmlName(target) !== 'video');
          this.onShapeChanged(target);
        }
      } else if (record.type === 'characterData') {
        this.onTextChanged(record.target as Text);
      } else {
        for (const node of record.addedNodes) this.onNodeAdded(node);
        for (const node of record.removedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) this.onNodeRemoved(node as Element, record.target);
        }
      }
    }
  }

  // Sites write scroll positions and the like into the inline style of html or
  // body on every frame, and a full scan for each would stall paging; yet the
  // custom properties of a theme set there reach the whole page, so it gets
  // one full scan once the style settles.
  private onCanvasStyleChanged(target: Element): void {
    this.schedule(target, false);
    this.view.clearTimeout(this.canvasStyleTimer);
    this.canvasStyleTimer = this.view.setTimeout(() => {
      this.canvasStyleTimer = 0;
      this.requestFullScan();
    }, CANVAS_STYLE_SETTLE_MS);
  }

  private onNodeAdded(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      this.onTextChanged(node as Text);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      if (htmlName(el) === 'style') this.onStylesChanged(el);
      else if (!isStylesheetLink(el)) {
        this.schedule(holdsVideo(el) ? playerAround(el) : el, true);
        this.onShapeChanged(el);
      }
    }
  }

  private onNodeRemoved(el: Element, parent: Node): void {
    if (isStyleSource(el)) this.onStylesChanged(parent);
    const holder = isShadowRoot(parent) ? parent.host : parent;
    if (!(holder instanceof Element)) return;
    if (holdsVideo(el)) this.schedule(playerAround(holder), true);
    this.onShapeChanged(holder);
  }

  // The styles of a shadow tree reach no further than its host.
  private onStylesChanged(source: Node): void {
    const tree = source.getRootNode();
    if (isShadowRoot(tree)) this.schedule(tree.host, true);
    else this.requestFullScan();
  }

  private onShapeChanged(shape: Element): void {
    if (!(shape instanceof SVGElement) || !this.isRunning()) return;
    this.changedIcons.add(outermostSvg(shape));
    this.frame ||= this.view.requestAnimationFrame(this.flush);
  }

  private onTextChanged(text: Text): void {
    const parent = flatParentOf(text);
    if (!parent) return;
    if (htmlName(parent) === 'style') this.onStylesChanged(parent);
    else if (isScanned(parent) && this.isRunning()) {
      this.changedTexts.add(parent);
      this.frame ||= this.view.requestAnimationFrame(this.flush);
    }
  }
}
