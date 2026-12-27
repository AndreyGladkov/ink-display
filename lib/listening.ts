// A site that hears its page went out of sight pauses its video, though the
// reader may have locked the phone only to go on listening. While something
// sounds, the page is not told; the engine itself still stops drawing it.
export class Listening {
  private isKeptFromPage = false;
  /** What the browser itself hears of the whole page, also from players out of reach here. */
  isHeard = false;

  constructor(private readonly doc: Document) {}

  start(): void {
    this.doc.defaultView!.addEventListener('visibilitychange', this.onChange, true);
  }

  get hidden(): boolean {
    return this.doc.hidden && !this.isKeptFromPage;
  }

  get visibilityState(): DocumentVisibilityState {
    return this.hidden ? 'hidden' : 'visible';
  }

  private readonly onChange = (event: Event): void => {
    const wasKept = this.isKeptFromPage;
    this.isKeptFromPage = this.doc.hidden && (this.isHeard || soundsIn(this.doc));
    if (wasKept || this.isKeptFromPage) event.stopImmediatePropagation();
  };
}

function soundsIn(root: Document | ShadowRoot): boolean {
  return [...root.querySelectorAll('*')].some((element) => {
    if (element.localName === 'video' || element.localName === 'audio') return isSounding(element as HTMLMediaElement);
    const shadow = (element as { openOrClosedShadowRoot?: ShadowRoot | null }).openOrClosedShadowRoot;
    return shadow ? soundsIn(shadow) : false;
  });
}

function isSounding(media: HTMLMediaElement): boolean {
  return !media.paused && !media.muted && media.volume > 0;
}

// Content scripts of one extension share their global object in a frame, which
// lets the script that talks to the browser reach the one that listens.
const shared = globalThis as { inkListening?: Listening };

export function shareListening(listening: Listening): void {
  shared.inkListening = listening;
}

export function hear(message: unknown): void {
  const { sounding } = (message ?? {}) as { sounding?: unknown };
  if (typeof sounding === 'boolean' && shared.inkListening) shared.inkListening.isHeard = sounding;
}
