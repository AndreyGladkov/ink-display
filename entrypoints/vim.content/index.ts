import './style.css';
import { browser } from 'wxt/browser';
import { hintActionFor, HintMode, OPEN_TAB_MESSAGE, type OpenTabMessage } from '@/lib/hints';
import { PAGE_BUTTONS_KEY, PageButtons } from '@/lib/pager';
import { PageSearch, searchKeyFor } from '@/lib/search';
import { VIM_KEY } from '@/lib/injection';
import { startOnce } from '@/lib/instance';
import { deepestFocus } from '@/lib/shadow';
import { EdgeKeys, isTyping, jumpTo, stepFor, turnPage, VIM_NAVIGATION_KEY } from '@/lib/vim';

function focusedTarget(event: Event): EventTarget | null {
  const target = event.composedPath()[0] ?? null;
  return target instanceof Element ? deepestFocus(target) : target;
}

export default defineContentScript({
  matches: ['<all_urls>'],
  allFrames: true,
  runAt: 'document_start',
  main() {
    startOnce(globalThis, VIM_KEY, () => browser.runtime?.id !== undefined, (isOrphaned) => {
      let enabled = false;
      const controller = new AbortController();
      const { signal } = controller;
      const hints = new HintMode(document, (url) => {
        const message: OpenTabMessage = { type: OPEN_TAB_MESSAGE, url };
        void browser.runtime.sendMessage(message);
      });
      const search = new PageSearch(document, browser.i18n.getMessage('searchNotFound'));
      const edges = new EdgeKeys();
      const pager =
        window === window.top
          ? new PageButtons(document, {
              previous: browser.i18n.getMessage('pagePrevious'),
              next: browser.i18n.getMessage('pageNext'),
            })
          : null;
      const showPager = (shown: boolean): void => (shown ? pager?.show() : pager?.hide());
      void browser.storage.local.get([VIM_NAVIGATION_KEY, PAGE_BUTTONS_KEY]).then((stored) => {
        enabled = stored[VIM_NAVIGATION_KEY] === true;
        showPager(stored[PAGE_BUTTONS_KEY] === true);
      });
      const stopAll = (): void => {
        hints.stop();
        hints.unhover();
        search.close();
        search.clear();
      };
      const onStorageChanged = (changes: Record<string, { newValue?: unknown }>, area: string): void => {
        if (area === 'local' && PAGE_BUTTONS_KEY in changes) showPager(changes[PAGE_BUTTONS_KEY]?.newValue === true);
        if (area === 'local' && VIM_NAVIGATION_KEY in changes) {
          enabled = changes[VIM_NAVIGATION_KEY]?.newValue === true;
          if (!enabled) stopAll();
        }
      };
      browser.storage.onChanged.addListener(onStorageChanged);
      const keepFromPage = (event: Event): void => {
        if (search.owns(event)) event.stopImmediatePropagation();
      };
      // The page buttons stay on screen until a handler finds the run
      // orphaned; scrolling and pressing are what the reader does next.
      const checkOrphaned = (): void => void isOrphaned();
      window.addEventListener('scroll', checkOrphaned, { capture: true, passive: true, signal });
      window.addEventListener('pointerdown', checkOrphaned, { capture: true, signal });
      window.addEventListener('keyup', keepFromPage, { capture: true, signal });
      window.addEventListener('keypress', keepFromPage, { capture: true, signal });
      window.addEventListener(
        'keydown',
        (event) => {
          if (isOrphaned() || !enabled) return;
          if (search.owns(event)) {
            if (search.handleKey(event)) event.preventDefault();
            event.stopImmediatePropagation();
            return;
          }
          if (hints.active) {
            if (!hints.handle(event)) return;
          } else {
            if (isTyping(focusedTarget(event))) return;
            if (event.code === 'Escape' && hints.hovering) {
              hints.unhover();
              return;
            }
            if (event.code === 'Escape' && search.highlighted) {
              search.clear();
              return;
            }
            if (!handleCommand(event)) return;
          }
          event.preventDefault();
          event.stopImmediatePropagation();
        },
        { capture: true, signal },
      );

      function handleCommand(event: KeyboardEvent): boolean {
        const edge = edges.read(event);
        if (edge) {
          if (edge !== 'pending') jumpTo(document, edge);
          return true;
        }
        const step = stepFor(event);
        if (step) {
          turnPage(document, step);
          return true;
        }
        const hintAction = hintActionFor(event);
        if (hintAction) {
          hints.start(hintAction);
          return true;
        }
        const searchKey = searchKeyFor(event);
        if (searchKey === 'open') search.open();
        else if (searchKey && search.hasQuery) search.go(searchKey);
        else return false;
        return true;
      }

      return () => {
        controller.abort();
        stopAll();
        pager?.hide();
        browser.storage.onChanged.removeListener(onStorageChanged);
      };
    });
  },
});
