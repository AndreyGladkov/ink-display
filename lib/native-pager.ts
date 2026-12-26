import { sitesOf } from './sites';
import { currentPage, type Edge, jumpTo, type PagePosition, turnWholePage } from './vim';

export const NATIVE_APP = 'inkbrowser';

export type PageCommand = { turn: 1 | -1 } | { jump: Edge };

export interface Display {
  enabled: boolean;
  excluded: string[];
}

export function displayOf(message: unknown): Display | null {
  const { display } = (message ?? {}) as { display?: { enabled?: unknown; excluded?: unknown } };
  return typeof display?.enabled === 'boolean' ? { enabled: display.enabled, excluded: sitesOf(display.excluded) } : null;
}

export interface Place extends PagePosition {
  zoomed: boolean;
}

const ZOOMED_FROM = 1.01;

export function commandOf(message: unknown): PageCommand | null {
  const { turn, jump } = (message ?? {}) as { turn?: unknown; jump?: unknown };
  if (turn === 1 || turn === -1) return { turn };
  if (jump === 'start' || jump === 'end') return { jump };
  return null;
}

export function isSamePlace(one: Place | null, other: Place): boolean {
  return one !== null && one.page === other.page && one.pages === other.pages && one.atStart === other.atStart && one.atEnd === other.atEnd && one.zoomed === other.zoomed;
}

// A page behind another screen has no height, and its count of pages is then
// infinite: GeckoView crashes on a number that JSON cannot hold.
export function isTellable({ page, pages }: PagePosition): boolean {
  return Number.isFinite(page) && Number.isFinite(pages);
}

// Ink Browser draws the page row itself, under the page rather than over it,
// so here the page is only turned and its place told.
export class NativePager {
  private told: Place | null = null;
  private frame = 0;
  private readonly controller = new AbortController();
  private readonly resizes: ResizeObserver;
  private readonly additions: MutationObserver;

  constructor(
    private readonly doc: Document,
    private readonly tell: (place: Place) => void,
  ) {
    this.resizes = new ResizeObserver(this.requestTell);
    this.additions = new MutationObserver(this.requestTell);
  }

  start(): void {
    const view = this.doc.defaultView!;
    const { signal } = this.controller;
    view.addEventListener('scroll', this.requestTell, { capture: true, passive: true, signal });
    view.addEventListener('resize', this.requestTell, { signal });
    view.addEventListener('load', this.requestTell, { signal });
    view.visualViewport?.addEventListener('resize', this.requestTell, { signal });
    this.resizes.observe(this.doc.documentElement);
    this.additions.observe(this.doc.documentElement, { childList: true, subtree: true });
    this.requestTell();
  }

  stop(): void {
    this.controller.abort();
    this.resizes.disconnect();
    this.additions.disconnect();
    this.doc.defaultView?.cancelAnimationFrame(this.frame);
  }

  run(command: PageCommand): void {
    if ('turn' in command) turnWholePage(this.doc, command.turn);
    else jumpTo(this.doc, command.jump);
    this.requestTell();
  }

  private readonly requestTell = (): void => {
    this.frame ||= this.doc.defaultView!.requestAnimationFrame(() => {
      this.frame = 0;
      if (!this.doc.body) return;
      const zoomed = (this.doc.defaultView!.visualViewport?.scale ?? 1) > ZOOMED_FROM;
      const place = { ...currentPage(this.doc), zoomed };
      if (!isTellable(place) || isSamePlace(this.told, place)) return;
      this.told = place;
      this.tell(place);
    });
  };
}
