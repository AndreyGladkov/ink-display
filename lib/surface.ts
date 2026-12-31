import { composite, WHITE, type Rgba } from './color';
import type { ColorResolver } from './color-resolver';
import { hasUrlImage, isGradientOnly, isMasked } from './css-values';
import { flatParentOf } from './shadow';

interface Paint {
  background: Rgba | null;
  shown: Rgba | null;
  backdrop: Backdrop | null;
  hasImage: boolean;
  opacity: number;
  overlay: boolean;
}

export type ColorScheme = 'light' | 'dark';

export type Backdrop = '::before' | '::after';

export interface BackdropStyle {
  content: string;
  position: string;
  zIndex: string;
  top: string;
  right: string;
  bottom: string;
  left: string;
  backgroundColor: string;
  backgroundImage: string;
}

const OUT_OF_FLOW = new Set(['fixed', 'absolute']);
export const BACKDROPS: Backdrop[] = ['::before', '::after'];
const NO_BOX = new Set(['none', 'normal']);
const MAX_BACKDROP_INSET_PX = 1;
const MIN_MEDIA_SIZE = 48;
// Chrome paints a dark canvas #121212; Firefox's #1c1b22 reads the same for
// every decision taken here.
const DARK_CANVAS: Rgba = { r: 18, g: 18, b: 18, a: 1 };

// Of the schemes a page supports the browser uses the reader's preferred one,
// or else the first, which is how a page with a transparent root gets a dark
// canvas and light default text.
export function usedColorScheme(declared: string, prefersDark: boolean): ColorScheme {
  const schemes = declared.split(/\s+/).filter((scheme) => scheme === 'light' || scheme === 'dark');
  if (schemes.includes(prefersDark ? 'dark' : 'light')) return prefersDark ? 'dark' : 'light';
  return schemes[0] === 'dark' ? 'dark' : 'light';
}

export function isMediaSized(el: Element): boolean {
  const { offsetWidth, offsetHeight } = el as HTMLElement;
  return offsetWidth >= MIN_MEDIA_SIZE && offsetHeight >= MIN_MEDIA_SIZE;
}

// The viewport without scrollbars, which the client size of the root gives
// in standards mode; in quirks mode the root's is the size of its box, which
// grows with the page, and the body's, as the scrolling element, gives it.
export function viewportSize(doc: Document): { width: number; height: number } {
  const { clientWidth, clientHeight } = doc.scrollingElement ?? doc.documentElement;
  return { width: clientWidth, height: clientHeight };
}

// Design systems such as Jenkins paint the background of a button on a
// pseudo-element stretched over it and stacked beneath its content, so that
// its colour can change without restyling the button. One stacked above the
// content is an overlay instead, and its colour no background. Only a
// positioned element can hold one, as the box its insets are taken from.
export function isBackdrop(style: BackdropStyle): boolean {
  return (
    !NO_BOX.has(style.content) &&
    style.position === 'absolute' &&
    parseInt(style.zIndex, 10) < 0 &&
    !hasUrlImage(style.backgroundImage) &&
    [style.top, style.right, style.bottom, style.left].every(
      (inset) => inset.endsWith('px') && Math.abs(parseFloat(inset)) <= MAX_BACKDROP_INSET_PX,
    )
  );
}

// An image on an element too small for a picture is an arrow or a badge drawn
// over the background colour, which still decides how the element looks.
function hidesBackground(el: Element, backgroundImage: string): boolean {
  return backgroundImage !== 'none' && !isGradientOnly(backgroundImage) && isMediaSized(el);
}

export class SurfaceReader {
  private readonly paints = new Map<Element, Paint>();
  private readonly prefersDark: MediaQueryList;
  private readonly metas: HTMLCollectionOf<HTMLMetaElement>;
  private canvas = WHITE;

  constructor(
    private readonly view: Window,
    readonly color: ColorResolver,
    private readonly originalBackground: (el: Element) => string | undefined,
  ) {
    this.prefersDark = view.matchMedia('(prefers-color-scheme: dark)');
    this.metas = view.document.getElementsByTagName('meta');
  }

  reset(): void {
    this.paints.clear();
    this.canvas = this.readCanvas();
  }

  // The meta tag sets the scheme only while the root's style leaves it normal.
  private readCanvas(): Rgba {
    const doc = this.view.document;
    const root = doc.documentElement;
    if (!root) return WHITE;
    const style = this.view.getComputedStyle(root).colorScheme;
    const declared =
      style && style !== 'normal' ? style : (this.declaredScheme()?.getAttribute('content') ?? '');
    return usedColorScheme(declared, this.prefersDark.matches) === 'dark' ? DARK_CANVAS : WHITE;
  }

  // A selector search runs over the whole document at every scan; the live
  // list of meta elements is kept up to date by the browser.
  private declaredScheme(): HTMLMetaElement | undefined {
    for (const meta of this.metas) {
      if (meta.name === 'color-scheme') return meta;
    }
    return undefined;
  }

  // The colour the site paints the element with, on itself or on its backdrop.
  siteBackground(el: Element): string {
    return this.view.getComputedStyle(el, this.backdrop(el)).backgroundColor;
  }

  ownBackground(el: Element): Rgba | null {
    return this.paint(el).shown;
  }

  backdrop(el: Element): Backdrop | null {
    return this.paint(el).backdrop;
  }

  background(el: Element): Rgba | null {
    return this.composite(el, (paint) => paint.background);
  }

  shownBackground(el: Element): Rgba | null {
    return this.composite(el, (paint) => paint.shown);
  }

  private composite(el: Element, layerOf: (paint: Paint) => Rgba | null): Rgba | null {
    const layers: Rgba[] = [];
    for (let node: Element | null = el; node; node = flatParentOf(node)) {
      const paint = this.paint(node);
      if (paint.hasImage) return null;
      const layer = layerOf(paint);
      if (layer && layer.a > 0) {
        layers.push(layer);
        if (layer.a >= 1) break;
      }
    }
    return layers.reduceRight((under, layer) => composite(layer, under), this.canvas);
  }

  // A translucent in-flow background shows its ancestors, which background()
  // composites; a translucent layer spread over the whole viewport shows
  // whatever page content lies beneath, as modal backdrops do, so its colour
  // says nothing about the page.
  isOverlay(el: Element): boolean {
    return this.paint(el).overlay;
  }

  isInsideOverlay(el: Element): boolean {
    for (let node: Element | null = el; node; node = flatParentOf(node)) {
      if (this.paint(node).overlay) return true;
    }
    return false;
  }

  opacity(el: Element): number {
    let opacity = 1;
    for (let node: Element | null = el; node; node = flatParentOf(node)) {
      opacity *= this.paint(node).opacity;
    }
    return opacity;
  }

  private findBackdrop(el: Element): Backdrop | null {
    return (
      BACKDROPS.find((pseudo) => {
        const style = this.view.getComputedStyle(el, pseudo);
        return isBackdrop(style) && (this.color(style.backgroundColor)?.a ?? 0) > 0;
      }) ?? null
    );
  }

  // The viewport is told in whole pixels and may be a fraction of one narrower,
  // as on a phone whose screen is 370.8 pixels wide.
  isSpreadOverViewport(el: Element, style: CSSStyleDeclaration): boolean {
    if (!OUT_OF_FLOW.has(style.position)) return false;
    const { width, height } = el.getBoundingClientRect();
    const viewport = viewportSize(this.view.document);
    return width > viewport.width - 1 && height > viewport.height - 1;
  }

  private paint(el: Element): Paint {
    let paint = this.paints.get(el);
    if (!paint) {
      const style = this.view.getComputedStyle(el);
      const masked = isMasked(style);
      const own = masked ? null : this.color(style.backgroundColor);
      const backdrop = masked || (own && own.a > 0) || style.position === 'static' ? null : this.findBackdrop(el);
      const shown = backdrop ? this.color(this.view.getComputedStyle(el, backdrop).backgroundColor) : own;
      const original = this.originalBackground(el);
      const background = original === undefined || masked ? shown : this.color(original);
      paint = {
        background,
        shown,
        backdrop,
        hasImage: hidesBackground(el, style.backgroundImage),
        opacity: Number(style.opacity),
        overlay:
          !!background &&
          background.a > 0 &&
          background.a < 1 &&
          this.isSpreadOverViewport(el, style),
      };
      this.paints.set(el, paint);
    }
    return paint;
  }
}
