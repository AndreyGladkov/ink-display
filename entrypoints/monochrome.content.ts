import { MONOCHROME_FLAG } from '@/lib/injection';

export default defineContentScript({
  matches: ['<all_urls>'],
  registration: 'runtime',
  noScriptStartedPostMessage: true,
  main() {
    (globalThis as unknown as Record<symbol, boolean>)[Symbol.for(MONOCHROME_FLAG)] = true;
  },
});
