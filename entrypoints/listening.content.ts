import { Listening, shareListening } from '@/lib/listening';

declare function exportFunction<T extends (...args: never[]) => unknown>(func: T, target: object): T;

export default defineContentScript({
  matches: ['<all_urls>'],
  allFrames: true,
  matchAboutBlank: true,
  runAt: 'document_start',
  main() {
    const listening = new Listening(document);
    listening.start();
    shareListening(listening);
    // Firefox shows a content script the page's objects without the page's own
    // changes, so what the page reads has to be changed on its side.
    const page = (window as unknown as { wrappedJSObject: { Document: { prototype: object } } }).wrappedJSObject.Document.prototype;
    Object.defineProperty(page, 'hidden', { configurable: true, enumerable: true, get: exportFunction(() => listening.hidden, window) });
    Object.defineProperty(page, 'visibilityState', { configurable: true, enumerable: true, get: exportFunction(() => listening.visibilityState, window) });
  },
});
