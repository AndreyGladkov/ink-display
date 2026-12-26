// A page restored from the back/forward cache keeps the state it was frozen
// in, and a prerendered page the state it was rendered in: neither was a tab's
// current document when the toggle ran.
export function onMissedToggles(win: EventTarget, doc: EventTarget, sync: () => void, signal?: AbortSignal): void {
  win.addEventListener(
    'pageshow',
    (event) => {
      if ((event as PageTransitionEvent).persisted) sync();
    },
    { signal },
  );
  doc.addEventListener('prerenderingchange', sync, { once: true, signal });
}
