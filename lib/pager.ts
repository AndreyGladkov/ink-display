import { parentOf } from './surface';
import { layerParent } from './top-layer';
import { currentPage, type Edge, jumpTo, pageScroller, turnWholePage } from './vim';

export const PAGE_BUTTONS_KEY = 'pageButtons';

export interface PagerLabels {
  previous: string;
  next: string;
}

const PAGER_ATTR = 'data-ink-pager';
const LIFTED_ATTR = 'data-ink-lifted';
const ROOM_ATTR = 'data-ink-pager-room';

const OWN_HOST = 'ink-display-pager';
const PROBE_INSET = 8;
// Android's long-press timeout.
const LONG_PRESS_MS = 500;
const LOAD_WAIT_MS = 3000;
const SVG = 'http://www.w3.org/2000/svg';
const CHEVRON_UP = 'M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6z';
const CHEVRON_DOWN = 'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z';
// The footer row of Ink Phone's paged lists: borderless arrows at the ends,
// the page number between them, and a pressed button inverted.
const BAR_STYLE = `
  :host {
    all: initial !important;
    position: fixed !important;
    inset: auto 0 0 0 !important;
    width: auto !important;
    height: auto !important;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
    background: transparent !important;
    overflow: visible !important;
  }
  div {
    display: flex;
    align-items: stretch;
    border-top: 2px solid #000;
    padding-bottom: env(safe-area-inset-bottom);
    background: #fff;
    color: #000;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 56px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: #fff;
    color: #000;
    -webkit-tap-highlight-color: transparent;
  }
  button.pressed { background: #000; color: #fff; }
  button[hidden] { display: flex; visibility: hidden; }
  svg { width: 32px; height: 32px; fill: currentColor; }
  output { flex: 1; align-self: center; text-align: center; font: 500 14.4px/1 system-ui, sans-serif; }
`;

export class PageButtons {
  private host: HTMLElement | null = null;
  private up: HTMLButtonElement | null = null;
  private down: HTMLButtonElement | null = null;
  private label: HTMLOutputElement | null = null;
  private wanted = false;
  private roomy: Element | null = null;
  private frame = 0;
  private loadTimer = 0;
  private readonly resizes: ResizeObserver;
  private readonly additions: MutationObserver;

  constructor(
    private readonly doc: Document,
    private readonly labels: PagerLabels,
  ) {
    this.resizes = new ResizeObserver(this.requestUpdate);
    this.additions = new MutationObserver(this.requestUpdate);
  }

  // The bar waits for the load: a server-rendered app hydrating the document
  // takes a node it did not render for a mismatch and renders itself anew.
  // A stalled request, such as an ad that never answers, holds the load back
  // for good, so the wait is cut short; should hydration come later still,
  // the update puts back a bar it took out.
  show(): void {
    this.wanted = true;
    if (this.doc.readyState !== 'complete') {
      const view = this.doc.defaultView!;
      view.addEventListener('load', this.mount, { once: true });
      this.loadTimer ||= view.setTimeout(this.mount, LOAD_WAIT_MS);
      return;
    }
    this.mount();
  }

  hide(): void {
    this.wanted = false;
    this.stopWaiting();
    this.host?.remove();
    this.host = this.up = this.down = this.label = null;
    const view = this.doc.defaultView!;
    view.cancelAnimationFrame(this.frame);
    this.frame = 0;
    view.removeEventListener('scroll', this.requestUpdate, true);
    view.removeEventListener('resize', this.requestUpdate);
    view.removeEventListener('focusin', this.requestUpdate, true);
    this.resizes.disconnect();
    this.additions.disconnect();
    this.doc.documentElement.removeAttribute(PAGER_ATTR);
    this.roomy?.removeAttribute(ROOM_ATTR);
    this.roomy = null;
    for (const el of this.doc.querySelectorAll(`[${LIFTED_ATTR}]`)) el.removeAttribute(LIFTED_ATTR);
  }

  private stopWaiting(): void {
    const view = this.doc.defaultView!;
    view.removeEventListener('load', this.mount);
    view.clearTimeout(this.loadTimer);
    this.loadTimer = 0;
  }

  private readonly mount = (): void => {
    this.stopWaiting();
    if (!this.wanted || this.host) return;
    this.host = this.doc.createElement('ink-display-pager');
    this.host.popover = 'manual';
    const root = this.host.attachShadow({ mode: 'open' });
    const style = this.doc.createElement('style');
    style.textContent = BAR_STYLE;
    const bar = this.doc.createElement('div');
    this.up = this.button(this.labels.previous, CHEVRON_UP, -1, 'start');
    this.down = this.button(this.labels.next, CHEVRON_DOWN, 1, 'end');
    this.label = this.doc.createElement('output');
    bar.append(this.up, this.label, this.down);
    root.append(style, bar);
    this.place(this.host);
    const view = this.doc.defaultView!;
    view.addEventListener('scroll', this.requestUpdate, { capture: true, passive: true });
    view.addEventListener('resize', this.requestUpdate);
    view.addEventListener('focusin', this.requestUpdate, true);
    this.resizes.observe(this.doc.documentElement);
    this.additions.observe(this.doc.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open'],
    });
    this.doc.documentElement.setAttribute(PAGER_ATTR, '');
    this.update();
  };

  // A tap turns a page; holding the button jumps to that end, once the hold
  // lasts as long as Android takes for a long press, without waiting for the
  // release.
  private button(name: string, icon: string, sign: 1 | -1, edge: Edge): HTMLButtonElement {
    const button = this.doc.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', name);
    const svg = this.doc.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = this.doc.createElementNS(SVG, 'path');
    path.setAttribute('d', icon);
    svg.append(path);
    button.append(svg);
    let timer = 0;
    let jumped = false;
    const release = (): void => {
      clearTimeout(timer);
      button.classList.remove('pressed');
    };
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      clearTimeout(timer);
      jumped = false;
      button.classList.add('pressed');
      timer = this.doc.defaultView!.setTimeout(() => {
        jumped = true;
        release();
        jumpTo(this.doc, edge);
        this.update();
      }, LONG_PRESS_MS);
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      if (jumped) {
        jumped = false;
        return;
      }
      turnWholePage(this.doc, sign);
      this.update();
    });
    return button;
  }

  private readonly requestUpdate = (): void => {
    this.frame ||= this.doc.defaultView!.requestAnimationFrame(() => {
      this.frame = 0;
      this.update();
    });
  };

  // A modal dialog opening or closing, or a site rendering its body anew, moves
  // the bar or takes it out; it is put back where it can be pressed. A modal
  // dialog inside a shadow tree reports no mutation, but takes the focus.
  // A popover joins the top layer, out of reach of the root's filter and of
  // the page's stacking contexts.
  private place(host: HTMLElement): void {
    const parent = layerParent(this.doc, this.doc.body ?? this.doc.documentElement);
    if (host.parentElement === parent) return;
    parent.append(host);
    host.showPopover?.();
  }

  private update(): void {
    if (!this.host || !this.up || !this.down || !this.label) return;
    this.place(this.host);
    const barTop = this.host.getBoundingClientRect().top;
    this.lift(barTop);
    this.makeRoom(barTop);
    const { page, pages, atStart, atEnd } = currentPage(this.doc);
    this.up.hidden = atStart;
    this.down.hidden = atEnd;
    this.label.textContent = `${page} / ${pages}`;
  }

  // The bar takes the bottom of the screen, where sites pin their own bars,
  // cookie notices and tab bars; those are lifted above it to stay in reach.
  // A lifted element is told apart by where it would sit unlifted, as hit
  // tests at the bottom no longer find it there.
  private lift(barTop: number): void {
    const view = this.doc.defaultView!;
    const rise = view.innerHeight - barTop;
    const covered = new Set<Element>();
    for (const el of this.doc.querySelectorAll(`[${LIFTED_ATTR}]`)) {
      if (this.isBottomBar(el) && el.getBoundingClientRect().bottom + rise > barTop + 1) covered.add(el);
    }
    const y = (barTop + view.innerHeight) / 2;
    for (const x of [PROBE_INSET, view.innerWidth / 2, view.innerWidth - PROBE_INSET]) {
      for (const hit of this.doc.elementsFromPoint(x, y)) {
        for (let el: Element | null = hit; el; el = parentOf(el)) {
          if (el.localName === OWN_HOST) break;
          if (this.isBottomBar(el)) {
            covered.add(el);
            break;
          }
        }
      }
    }
    for (const el of this.doc.querySelectorAll(`[${LIFTED_ATTR}]`)) {
      if (!covered.has(el)) el.removeAttribute(LIFTED_ATTR);
    }
    for (const el of covered) el.setAttribute(LIFTED_ATTR, '');
  }

  // The end of the page, or of the block that scrolls in its place, is given
  // room to come out from under the bar. The room goes to that block alone:
  // given to the root of an app whose block scrolls, it would let the whole
  // app scroll by the bar's height and take its header off the screen.
  private makeRoom(barTop: number): void {
    const scroller = pageScroller(this.doc);
    const roomy =
      scroller === this.doc.scrollingElement || scroller.getBoundingClientRect().bottom > barTop ? scroller : null;
    if (roomy === this.roomy) return;
    this.roomy?.removeAttribute(ROOM_ATTR);
    roomy?.setAttribute(ROOM_ATTR, '');
    this.roomy = roomy;
  }

  // A sticky element counts only while held to the bottom, so one scrolling
  // past the bar with the text is left in place.
  private isBottomBar(el: Element): boolean {
    const view = this.doc.defaultView!;
    const style = view.getComputedStyle(el);
    if (style.position !== 'fixed' && !(style.position === 'sticky' && style.bottom !== 'auto')) return false;
    return el.getBoundingClientRect().height < view.innerHeight / 2;
  }
}
