import './style.css';
import { browser } from 'wxt/browser';
import { type Adapter, createAdapter } from '@/lib/adapter';
import { ADAPTER_KEY, DISPLAY_MODE_FLAG } from '@/lib/injection';
import { DISPLAY_MODE_KEYS, displayModeOf, isDisplayMode } from '@/lib/settings';

export default defineContentScript({
  matches: ['<all_urls>'],
  registration: 'runtime',
  cssInjectionMode: 'manual',
  noScriptStartedPostMessage: true,
  main() {
    const scope = globalThis as unknown as Record<symbol, unknown>;
    const key = Symbol.for(ADAPTER_KEY);
    let adapter = scope[key] as Adapter | undefined;
    if (!adapter?.isAlive()) {
      const created = createAdapter(document, () => browser.runtime?.id !== undefined);
      const initial = scope[Symbol.for(DISPLAY_MODE_FLAG)];
      created.setDisplayMode(isDisplayMode(initial) ? initial : 'grayscale');
      let revision = 0;
      const refreshMode = async () => {
        const requested = ++revision;
        const stored = await browser.storage.local.get(DISPLAY_MODE_KEYS);
        if (requested === revision) created.setDisplayMode(displayModeOf(stored));
      };
      browser.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && DISPLAY_MODE_KEYS.some((setting) => setting in changes)) void refreshMode();
      });
      void refreshMode();
      adapter = scope[key] = created;
    }
    adapter.enable();
  },
});
