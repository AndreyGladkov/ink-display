import './style.css';
import documentStyle from './style.css?raw';
import { browser } from 'wxt/browser';
import { type Adapter, createAdapter } from '@/lib/adapter';
import { MONOCHROME_KEY } from '@/lib/attributes';
import { ADAPTER_KEY, MONOCHROME_FLAG } from '@/lib/injection';
import { isSettingOn } from '@/lib/settings';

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
      const created = createAdapter(document, documentStyle, () => browser.runtime?.id !== undefined);
      void browser.storage.local.get(MONOCHROME_KEY).then((stored) => created.setMonochrome(isSettingOn(MONOCHROME_KEY, stored[MONOCHROME_KEY])));
      browser.storage.onChanged.addListener((changes, area) => {
        const change = changes[MONOCHROME_KEY];
        if (area === 'local' && change) created.setMonochrome(isSettingOn(MONOCHROME_KEY, change.newValue));
      });
      adapter = scope[key] = created;
    }
    adapter.setMonochrome(scope[Symbol.for(MONOCHROME_FLAG)] === true);
    adapter.enable();
  },
});
