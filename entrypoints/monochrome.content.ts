import { DISPLAY_MODE_FLAG } from '@/lib/injection';
import { type DisplayMode } from '@/lib/settings';

export default defineContentScript({
  matches: ['<all_urls>'],
  registration: 'runtime',
  noScriptStartedPostMessage: true,
  main() {
    (globalThis as unknown as Record<symbol, DisplayMode>)[Symbol.for(DISPLAY_MODE_FLAG)] = 'monochrome';
  },
});
