import { browser } from 'wxt/browser';
import { ROOT_ATTR } from '@/lib/attributes';
import { SYNC_KEY, SYNC_MESSAGE, type SyncMessage } from '@/lib/injection';
import { startOnce } from '@/lib/instance';
import { onMissedToggles } from '@/lib/sync';

export default defineContentScript({
  matches: ['<all_urls>'],
  registration: 'runtime',
  noScriptStartedPostMessage: true,
  main() {
    startOnce(globalThis, SYNC_KEY, () => browser.runtime?.id !== undefined, (isOrphaned) => {
      const controller = new AbortController();
      const sync = (): void => {
        if (isOrphaned()) return;
        const message: SyncMessage = {
          type: SYNC_MESSAGE,
          adapted: document.documentElement?.hasAttribute(ROOT_ATTR) ?? false,
        };
        void browser.runtime.sendMessage(message);
      };
      onMissedToggles(window, document, sync, controller.signal);
      // Scripts are registered by a frame's own address, while the site turned off is the tab's.
      if (window !== window.top) document.addEventListener('DOMContentLoaded', sync, { once: true, signal: controller.signal });
      return () => controller.abort();
    });
  },
});
